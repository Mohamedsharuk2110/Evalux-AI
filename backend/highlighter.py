"""
EvaluX AI — In-Document Evidence Highlighter & Persistent Artifact Engine

Generates verifiable, verbatim, rubric-grounded highlight artifacts for Mentor and HOD review:
- PDF  : Native annotated PDF via PyMuPDF (page.search_for + translucent yellow/cyan highlight annots)
- DOCX : Native highlighted Word document via python-docx (WD_COLOR_INDEX.YELLOW across multi-run spans & table cells)
         plus optional converted PDF preview when LibreOffice is installed
- PPTX : Annotated PDF when office converter is available, else slide-ordered transcript JSON + highlighted HTML
- TXT  : Exact character-offset JSON preview preserving whitespace/line breaks + escaped highlighted HTML artifact

Guarantees:
- Original uploaded bytes are NEVER modified.
- All generated files are written atomically inside UPLOAD_DIR / "highlighted".
- Generating highlights NEVER alters evaluation scores or triggers a second grading decision.
- Raises HighlightGenerationError (HTTP 422) if zero verbatim highlights can be matched.
"""

from __future__ import annotations

import copy
import hashlib
import html as html_lib
import json
import os
import re
import shutil
import subprocess
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

try:
    import pymupdf  # PyMuPDF
except ImportError:
    try:
        import fitz as pymupdf  # type: ignore
    except ImportError:
        pymupdf = None  # type: ignore

try:
    import docx
    from docx.enum.text import WD_COLOR_INDEX
    from docx.oxml import OxmlElement
    from docx.oxml.ns import qn
except ImportError:
    docx = None  # type: ignore
    WD_COLOR_INDEX = None  # type: ignore
    OxmlElement = None  # type: ignore
    qn = None  # type: ignore

try:
    import pptx
except ImportError:
    pptx = None  # type: ignore

try:
    from evaluator import ABL_RUBRICS
except ImportError:
    ABL_RUBRICS = {}

W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
XML_NS = "http://www.w3.org/XML/1998/namespace"

RUBRIC_KEYWORD_ANCHORS: Dict[str, List[str]] = {
    "title_and_problem": [
        "problem", "objective", "scope", "challenge", "aim", "background", "motivation",
        "formulation", "hypothesis", "statement", "issue", "research",
    ],
    "executive_summary": [
        "abstract", "summary", "overview", "conclude", "conclusion", "takeaway",
        "executive", "demonstrates", "proposes", "findings",
    ],
    "literature_survey": [
        "literature", "survey", "ieee", "acm", "springer", "arxiv", "citation", "references",
        "prior", "existing", "baseline", "study", "et al", "review",
    ],
    "formatting_structure": [
        "cover page", "learning outcome", "co-po", "rubric", "appendix", "appendices",
        "section", "table", "diagram", "methodology", "structure", "department",
    ],
    "algorithmic_rigor": [
        "algorithm", "equation", "formula", "complexity", "math", "matrix", "vector",
        "optimization", "gradient", "probability", "theorem", "pseudocode", "loss",
    ],
    "technical_architecture": [
        "architecture", "pipeline", "module", "component", "api", "database", "schema",
        "layer", "workflow", "framework", "system", "model", "interface", "service",
    ],
    "results_analysis": [
        "result", "accuracy", "latency", "precision", "recall", "f1", "metric", "benchmark",
        "experiment", "evaluation", "table", "observation", "data", "ms", "score", "%",
    ],
    "language_and_rigor": [
        "therefore", "consequently", "demonstrate", "evaluate", "validate", "verify",
        "implementation", "analysis", "discussion", "conclusion", "evidence",
    ],
    "domain_innovation": [
        "novel", "innovation", "original", "custom", "improved", "unique", "adaptive",
        "hybrid", "autonomous", "intelligent",
    ],
    "practical_viability": [
        "deploy", "production", "scalable", "real-world", "practical", "industry",
        "feasible", "performance", "security", "integration",
    ],
}


class HighlightGenerationError(Exception):
    def __init__(self, detail: str, status_code: int = 422):
        super().__init__(detail)
        self.detail = detail
        self.status_code = status_code


def _safe_id(raw_id: str) -> str:
    cleaned = re.sub(r"[^A-Za-z0-9_-]+", "_", str(raw_id or "submission")).strip("_")
    return cleaned or "submission"


def _atomic_write_bytes(dest: Path, data: bytes) -> None:
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_name(f".{dest.name}.tmp.{os.getpid()}")
    with open(tmp, "wb") as f:
        f.write(data)
        f.flush()
        os.fsync(f.fileno())
    os.replace(str(tmp), str(dest))


def _atomic_write_text(dest: Path, text: str) -> None:
    _atomic_write_bytes(dest, text.encode("utf-8"))


def _compute_file_sha256(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        while True:
            chunk = f.read(65536)
            if not chunk:
                break
            h.update(chunk)
    return h.hexdigest()


def _find_soffice() -> Optional[str]:
    soffice = shutil.which("soffice")
    if soffice:
        return soffice
    for candidate in (
        r"C:\Program Files\LibreOffice\program\soffice.exe",
        r"C:\Program Files (x86)\LibreOffice\program\soffice.exe",
    ):
        if os.path.exists(candidate):
            return candidate
    return None


def _convert_office_to_pdf(src_file: Path, dest_pdf: Path) -> bool:
    soffice = _find_soffice()
    if not soffice or not src_file.exists():
        return False
    tmp_out_dir = dest_pdf.parent / f".conv_{_safe_id(src_file.stem)}_{os.getpid()}"
    tmp_out_dir.mkdir(parents=True, exist_ok=True)
    try:
        cmd = [
            soffice,
            "--headless",
            "--convert-to",
            "pdf",
            "--outdir",
            str(tmp_out_dir),
            str(src_file),
        ]
        subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=30, check=False)
        generated = tmp_out_dir / f"{src_file.stem}.pdf"
        if generated.exists() and generated.stat().st_size > 0:
            tmp_dest = dest_pdf.with_name(f".{dest_pdf.name}.tmp.{os.getpid()}")
            shutil.move(str(generated), str(tmp_dest))
            os.replace(str(tmp_dest), str(dest_pdf))
            return dest_pdf.exists()
    except Exception:
        return False
    finally:
        shutil.rmtree(tmp_out_dir, ignore_errors=True)
    return False


def _extract_rubric_specs(submission: Dict[str, Any], assignment: Optional[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Build normalized rubric criteria list from existing evaluation without modifying any marks."""
    eval_data = submission.get("evaluation") or {}
    criteria_scores = eval_data.get("criteria_scores") or {}
    rubrics: List[Dict[str, Any]] = []

    if isinstance(criteria_scores, dict) and criteria_scores:
        for cid, cobj in criteria_scores.items():
            if not isinstance(cobj, dict):
                continue
            name = cobj.get("name") or str(cid).replace("_", " ").title()
            max_score = cobj.get("max_score", cobj.get("maxScore"))
            score = cobj.get("score")
            justification = cobj.get("justification") or cobj.get("feedback") or ""
            anchors = set(RUBRIC_KEYWORD_ANCHORS.get(cid, []))
            for tok in re.findall(r"\b[a-zA-Z]{4,}\b", f"{name} {justification}".lower()):
                anchors.add(tok)
            rubrics.append({
                "id": str(cid),
                "name": str(name),
                "weight": max_score if max_score is not None else 20,
                "score": score,
                "justification": str(justification),
                "keywords": anchors,
            })

    if not rubrics:
        act_type = (
            eval_data.get("activity_type")
            or (assignment or {}).get("activity_type")
            or "Case Study Analysis"
        )
        fallback_list = ABL_RUBRICS.get(act_type) or ABL_RUBRICS.get("Case Study Analysis") or []
        for idx, item in enumerate(fallback_list):
            cid = item.get("id", f"criterion_{idx+1}")
            name = item.get("name", f"Criterion {idx+1}")
            anchors = set(re.findall(r"\b[a-zA-Z]{4,}\b", name.lower()))
            # Map positional rubric indices to domain keyword clusters
            positional_keys = [
                "title_and_problem",
                "results_analysis",
                "technical_architecture",
                "formatting_structure",
                "language_and_rigor",
            ]
            if idx < len(positional_keys):
                anchors.update(RUBRIC_KEYWORD_ANCHORS.get(positional_keys[idx], []))
            rubrics.append({
                "id": cid,
                "name": name,
                "weight": 20,
                "score": None,
                "justification": "",
                "keywords": anchors,
            })

    if not rubrics:
        rubrics = [
            {
                "id": cid,
                "name": cid.replace("_", " ").title(),
                "weight": 10,
                "score": None,
                "justification": "",
                "keywords": set(words),
            }
            for cid, words in list(RUBRIC_KEYWORD_ANCHORS.items())[:5]
        ]

    # Add assignment reference keywords lightly across rubrics
    if assignment and assignment.get("reference_key"):
        ref_tokens = {
            w for w in re.findall(r"\b[a-zA-Z]{4,}\b", str(assignment["reference_key"]).lower())
            if len(w) >= 4
        }
        for r in rubrics:
            r["ref_keywords"] = ref_tokens
    else:
        for r in rubrics:
            r["ref_keywords"] = set()

    return rubrics


def _normalize_ws(s: str) -> str:
    return re.sub(r"\s+", " ", s or "").strip()


def _extract_candidate_passages_from_text(
    text: str,
    preserve_exact: bool = False,
) -> List[Tuple[str, int, int]]:
    """
    Extract genuine candidate sentences/lines from text with character offsets.
    Returns list of (verbatim_snippet, start_offset, end_offset).
    """
    if not text or not text.strip():
        return []

    candidates: List[Tuple[str, int, int]] = []
    # Split on sentence boundaries OR line breaks while tracking exact offsets
    line_pattern = re.compile(r"[^\r\n]+")
    for line_match in line_pattern.finditer(text):
        raw_line = line_match.group(0)
        line_start = line_match.start()
        stripped_line = raw_line.strip()
        if not stripped_line:
            continue

        # Split sentence spans inside line
        sent_pat = re.compile(r"[^.!?\n]+(?:[.!?]+|$)")
        for sm in sent_pat.finditer(raw_line):
            raw_piece = sm.group(0)
            lead_ws = len(raw_piece) - len(raw_piece.lstrip())
            trail_ws = len(raw_piece) - len(raw_piece.rstrip())
            trimmed = raw_piece.strip()
            if len(trimmed) < 18:
                continue
            words = re.findall(r"\b[A-Za-z0-9'’-]+\b", trimmed)
            if len(words) < 4:
                continue
            if len(trimmed) > 220 and not preserve_exact:
                # Split overly long clause cleanly on comma/semicolon while remaining exact substring
                sub_parts = [p.strip() for p in re.split(r"(?<=[,;:])\s+", trimmed) if len(p.strip()) >= 24]
                if sub_parts:
                    best_sub = sub_parts[0][:210].strip()
                    pos = text.find(best_sub, line_start)
                    if pos != -1:
                        candidates.append((best_sub, pos, pos + len(best_sub)))
                        continue
            abs_start = line_start + sm.start() + lead_ws
            abs_end = line_start + sm.end() - trail_ws
            if text[abs_start:abs_end] == trimmed:
                candidates.append((trimmed, abs_start, abs_end))

    return candidates


def _score_and_select_evidence(
    candidates: List[Dict[str, Any]],
    rubrics: List[Dict[str, Any]],
    min_target: int = 4,
    max_target: int = 8,
) -> List[Dict[str, Any]]:
    """
    Score candidate passages against existing rubric criteria and select 4-8 distinct matches.
    Never invents or pads fake matches if fewer genuine candidates exist.
    """
    if not candidates or not rubrics:
        return []

    scored_pairs: List[Tuple[float, int, Dict[str, Any], Dict[str, Any], List[str]]] = []

    for c_idx, cand in enumerate(candidates):
        snip = cand["text"]
        snip_lower = snip.lower()
        snip_tokens = set(re.findall(r"\b[a-zA-Z]{3,}\b", snip_lower))
        if len(snip_tokens) < 3:
            continue

        has_numbers = bool(re.search(r"\d+(\.\d+)?%?", snip))
        best_rubric = rubrics[0]
        best_score = -1.0
        best_hits: List[str] = []

        for r in rubrics:
            kw_hits = [kw for kw in r["keywords"] if kw in snip_lower]
            ref_hits = [rk for rk in r.get("ref_keywords", set()) if rk in snip_tokens]
            # Anchor domain relevance score
            s_val = (len(kw_hits) * 2.2) + (len(ref_hits) * 1.1)
            if has_numbers:
                s_val += 0.6
            if 45 <= len(snip) <= 185:
                s_val += 0.5
            if s_val > best_score:
                best_score = s_val
                best_rubric = r
                best_hits = kw_hits[:4] + ref_hits[:2]

        # Ensure substantive sentences still participate cleanly when domain overlap is modest
        if best_score > 0.5 or len(snip_tokens) >= 6:
            scored_pairs.append((best_score, c_idx, cand, best_rubric, best_hits))

    if not scored_pairs:
        return []

    # First pass: maximize rubric diversity by picking top passage per rubric criterion
    chosen: List[Dict[str, Any]] = []
    seen_norm: set[str] = set()
    used_rubrics: set[str] = set()

    # Sort best first, tiebreak by document order
    scored_pairs.sort(key=lambda item: (-item[0], item[1]))

    for s_val, c_idx, cand, r, hits in scored_pairs:
        if len(chosen) >= max_target:
            break
        norm = _normalize_ws(cand["text"]).lower()
        if norm in seen_norm:
            continue
        if r["id"] in used_rubrics and len(used_rubrics) < len(rubrics):
            continue
        seen_norm.add(norm)
        used_rubrics.add(r["id"])
        chosen.append(_build_highlight_entry(len(chosen) + 1, cand, r, hits))

    # Second pass: fill up to min(max_target, available) with highest scoring remaining distinct passages
    if len(chosen) < min_target:
        for s_val, c_idx, cand, r, hits in scored_pairs:
            if len(chosen) >= max_target:
                break
            norm = _normalize_ws(cand["text"]).lower()
            if norm in seen_norm:
                continue
            seen_norm.add(norm)
            chosen.append(_build_highlight_entry(len(chosen) + 1, cand, r, hits))

    # Sort final selected highlights back into reading order for clean reviewer UX
    chosen.sort(key=lambda x: (x.get("page") or x.get("slide_number") or 1, x.get("start_offset") or 0))
    for i, item in enumerate(chosen, start=1):
        item["id"] = f"hl_{i}"
        item["color"] = "yellow" if i % 2 == 1 else "cyan"
    return chosen


def _build_highlight_entry(
    idx: int,
    cand: Dict[str, Any],
    rubric: Dict[str, Any],
    matched_terms: List[str],
) -> Dict[str, Any]:
    weight = rubric.get("weight", 20)
    score = rubric.get("score")
    score_note = f"Recorded criterion score: {score}/{weight}. " if score is not None else ""
    terms_note = (
        f"Aligned terms: {', '.join(matched_terms[:4])}."
        if matched_terms
        else "Relevant substantive passage matching rubric scope."
    )
    justif = (rubric.get("justification") or "").strip()
    if justif and len(justif) <= 140:
        note = f"{score_note}{justif} ({terms_note})"
    else:
        note = f"{score_note}{terms_note}"

    return {
        "id": f"hl_{idx}",
        "text": cand["text"],
        "rubric": rubric["name"],
        "criterion_id": rubric["id"],
        "weight": weight,
        "max_score": weight,
        "score": score,
        "note": note.strip(),
        "color": "yellow" if idx % 2 == 1 else "cyan",
        "page": cand.get("page"),
        "slide_number": cand.get("slide_number"),
        "paragraph_index": cand.get("paragraph_index"),
        "start_offset": cand.get("start_offset"),
        "end_offset": cand.get("end_offset"),
        "is_table_cell": cand.get("is_table_cell", False),
    }


def _iter_docx_body_paragraphs(doc):
    """Yield (Paragraph, is_table_cell) in exact document reading order across body & nested tables."""
    from docx.table import Table
    from docx.text.paragraph import Paragraph

    def _walk_table(table: Table):
        for row in table.rows:
            for cell in row.cells:
                for p in cell.paragraphs:
                    yield p, True
                for nested in cell.tables:
                    yield from _walk_table(nested)

    for child in doc.element.body:
        tag = child.tag.split("}")[-1] if "}" in child.tag else child.tag
        if tag == "p":
            yield Paragraph(child, doc), False
        elif tag == "tbl":
            yield from _walk_table(Table(child, doc))


def _set_run_yellow_highlight(r_elem) -> None:
    rPr = r_elem.find(f"{{{W_NS}}}rPr")
    if rPr is None:
        rPr = OxmlElement("w:rPr")
        r_elem.insert(0, rPr)
    # Remove any pre-existing highlight tag to avoid schema duplicates
    for existing_hl in rPr.findall(f"{{{W_NS}}}highlight"):
        rPr.remove(existing_hl)
    hl = OxmlElement("w:highlight")
    hl.set(qn("w:val"), "yellow")
    rPr.append(hl)


def _clone_run_with_text(orig_r_elem, text_slice: str, apply_yellow: bool):
    new_r = OxmlElement("w:r")
    orig_rPr = orig_r_elem.find(f"{{{W_NS}}}rPr")
    if orig_rPr is not None:
        new_r.append(copy.deepcopy(orig_rPr))
    if apply_yellow:
        _set_run_yellow_highlight(new_r)

    t_elem = OxmlElement("w:t")
    if text_slice.startswith(" ") or text_slice.endswith(" ") or "  " in text_slice:
        t_elem.set(f"{{{XML_NS}}}space", "preserve")
    t_elem.text = text_slice
    new_r.append(t_elem)
    return new_r


def _highlight_span_in_docx_paragraph(paragraph, span_start: int, span_end: int) -> bool:
    """
    Highlight ONLY characters [span_start, span_end) inside a python-docx Paragraph,
    splitting multi-run formatting cleanly without altering unhighlighted runs,
    table cell borders, or font styles.
    """
    if span_start >= span_end:
        return False

    from docx.text.run import Run

    p_elem = paragraph._p
    run_entries = []
    cursor = 0
    for child in list(p_elem):
        if child.tag == f"{{{W_NS}}}r":
            r_obj = Run(child, paragraph)
            r_text = r_obj.text or ""
            r_len = len(r_text)
            if r_len > 0:
                run_entries.append((child, r_text, cursor, cursor + r_len))
                cursor += r_len
        elif child.tag.endswith("}hyperlink"):
            # Account for hyperlink child text offsets accurately so offsets never drift
            for sub_r in child.findall(f"{{{W_NS}}}r"):
                r_obj = Run(sub_r, paragraph)
                r_text = r_obj.text or ""
                r_len = len(r_text)
                if r_len > 0:
                    run_entries.append((sub_r, r_text, cursor, cursor + r_len, child))
                    cursor += r_len

    matched_any = False
    for entry in run_entries:
        if len(entry) == 4:
            r_elem, r_text, r_start, r_end = entry
            parent_elem = p_elem
        else:
            r_elem, r_text, r_start, r_end, parent_elem = entry

        if r_end <= span_start or r_start >= span_end:
            continue
        local_start = max(0, span_start - r_start)
        local_end = min(len(r_text), span_end - r_start)
        if local_start >= local_end:
            continue

        t_nodes = r_elem.findall(f"{{{W_NS}}}t")
        has_non_text = any(
            sub.tag not in (f"{{{W_NS}}}rPr", f"{{{W_NS}}}t") for sub in r_elem
        )
        # If run has special XML children like tabs/breaks alongside text, or lacks pure <w:t> text,
        # highlight in place when fully covered
        if has_non_text or not t_nodes:
            _set_run_yellow_highlight(r_elem)
            matched_any = True
            continue

        matched_any = True
        before = r_text[:local_start]
        middle = r_text[local_start:local_end]
        after = r_text[local_end:]

        children_list = list(parent_elem)
        if r_elem not in children_list:
            continue
        insert_pos = children_list.index(r_elem)
        parent_elem.remove(r_elem)

        pieces = []
        if before:
            pieces.append(_clone_run_with_text(r_elem, before, apply_yellow=False))
        if middle:
            pieces.append(_clone_run_with_text(r_elem, middle, apply_yellow=True))
        if after:
            pieces.append(_clone_run_with_text(r_elem, after, apply_yellow=False))

        for offset_i, piece in enumerate(pieces):
            parent_elem.insert(insert_pos + offset_i, piece)

    return matched_any


def _pdf_search_passage_quads(page, passage_text: str) -> List[Any]:
    """
    Find quads for passage_text on a PyMuPDF page, handling wrapped lines and minor spacing differences.
    """
    if pymupdf is None:
        return []
    flags = getattr(pymupdf, "TEXT_DEHYPHENATE", 0)
    quads = page.search_for(passage_text, quads=True, flags=flags)
    if quads:
        return list(quads)

    # Normalized whitespace retry
    norm_text = re.sub(r"\s+", " ", passage_text).strip()
    if norm_text != passage_text:
        q_norm = page.search_for(norm_text, quads=True, flags=flags)
        if q_norm:
            return list(q_norm)

    # Fallback for heavily wrapped/column lines: combine leading + trailing multi-word clause quads
    words = norm_text.split()
    if len(words) >= 6:
        mid = len(words) // 2
        head_q = page.search_for(" ".join(words[:mid]), quads=True, flags=flags) or []
        tail_q = page.search_for(" ".join(words[mid:]), quads=True, flags=flags) or []
        combined = list(head_q) + list(tail_q)
        if combined:
            return combined
        q_lead = page.search_for(" ".join(words[:6]), quads=True, flags=flags)
        if q_lead:
            return list(q_lead)
    return []


def _annotate_pdf_bytes(
    source_pdf_path: Path,
    dest_pdf_path: Path,
    highlights: List[Dict[str, Any]],
) -> List[Dict[str, Any]]:
    """
    Apply PyMuPDF translucent yellow/cyan highlight annotations to a copy of source PDF.
    Original PDF is opened read-only and saved atomically to dest_pdf_path.
    Returns subset of highlights that physically matched at least one annotation quad.
    """
    if pymupdf is None:
        raise HighlightGenerationError("PyMuPDF is required for PDF annotation.", status_code=500)

    matched_highlights: List[Dict[str, Any]] = []
    seen_rect_keys: set[Tuple[int, int, int, int, int]] = set()

    with pymupdf.open(str(source_pdf_path)) as doc:
        if doc.is_encrypted or getattr(doc, "needs_pass", False):
            raise HighlightGenerationError("Cannot highlight encrypted or password-protected PDF.")

        for idx, hl in enumerate(highlights):
            target_page_num = hl.get("page")
            passage_text = hl["text"]
            annotated = False

            # Search target page first, then scan all pages if needed
            page_indices = list(range(len(doc)))
            if isinstance(target_page_num, int) and 1 <= target_page_num <= len(doc):
                p0 = target_page_num - 1
                page_indices = [p0] + [i for i in page_indices if i != p0]

            for p_idx in page_indices:
                page = doc[p_idx]
                quads = _pdf_search_passage_quads(page, passage_text)
                if not quads:
                    continue

                # Guard against annotating the exact same bounding box for repeated phrases
                filtered_quads = []
                for q in quads:
                    r = q.rect if hasattr(q, "rect") else q
                    rect_key = (p_idx, int(r.x0), int(r.y0), int(r.x1), int(r.y1))
                    if rect_key not in seen_rect_keys:
                        seen_rect_keys.add(rect_key)
                        filtered_quads.append(q)

                if not filtered_quads:
                    continue

                annot = page.add_highlight_annot(filtered_quads)
                if annot is not None:
                    is_yellow = (hl.get("color", "yellow") == "yellow")
                    stroke_rgb = (1.0, 0.92, 0.25) if is_yellow else (0.22, 0.85, 0.96)
                    annot.set_colors(stroke=stroke_rgb)
                    annot.set_opacity(0.38)
                    annot.set_info(
                        title=f"{hl['rubric']} (Weight: {hl['weight']})",
                        content=hl["note"],
                        subject=hl["rubric"],
                    )
                    annot.update()

                hl["page"] = p_idx + 1
                matched_highlights.append(hl)
                annotated = True
                break

            if not annotated:
                continue

        if not matched_highlights:
            raise HighlightGenerationError(
                "Zero verbatim rubric evidence passages matched inside the PDF document.",
                status_code=422,
            )

        pdf_bytes = doc.tobytes(garbage=3, deflate=True)
        _atomic_write_bytes(dest_pdf_path, pdf_bytes)

    return matched_highlights


def _render_highlighted_html_artifact(
    title: str,
    highlights: List[Dict[str, Any]],
    body_html: str,
    format_notice: Optional[str] = None,
) -> str:
    legend_items = []
    for hl in highlights:
        bg = "#fef08a" if hl.get("color", "yellow") == "yellow" else "#a5f3fc"
        loc = f"Page {hl['page']}" if hl.get("page") else (f"Slide {hl['slide_number']}" if hl.get("slide_number") else f"Chars {hl['start_offset']}-{hl['end_offset']}")
        legend_items.append(
            f"<li style='margin-bottom:8px;padding:10px;border:1px solid #cbd5e1;border-radius:10px;background:#f8fafc;'>"
            f"<span style='display:inline-block;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;background:{bg};color:#090d16;'>"
            f"{html_lib.escape(hl['rubric'])} (Weight: {html_lib.escape(str(hl['weight']))})</span> "
            f"<span style='font-family:monospace;font-size:11px;color:#475569;margin-left:6px;'>{html_lib.escape(loc)}</span>"
            f"<div style='font-size:12px;color:#334155;margin-top:4px;'>{html_lib.escape(hl['note'])}</div>"
            f"</li>"
        )
    notice_block = (
        f"<div style='padding:10px 14px;border-radius:10px;background:#fef3c7;border:1px solid #f59e0b;color:#451a03;font-size:12px;margin-bottom:16px;'>{html_lib.escape(format_notice)}</div>"
        if format_notice
        else ""
    )
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>{html_lib.escape(title)} — Evidence Highlights</title>
<style>
  body {{ font-family: system-ui, -apple-system, sans-serif; color: #090d16; background: #f8fafc; margin: 0; padding: 24px; line-height: 1.6; }}
  .container {{ max-width: 960px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 28px; box-shadow: 0 12px 32px rgba(15,23,42,0.08); }}
  mark.hl-yellow {{ background: #fef08a; color: #090d16; padding: 1px 3px; border-radius: 4px; }}
  mark.hl-cyan {{ background: #a5f3fc; color: #090d16; padding: 1px 3px; border-radius: 4px; }}
  pre.txt-stage {{ white-space: pre-wrap; word-break: break-word; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 13px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 20px; color: #0f172a; }}
  .slide-box {{ border: 1px solid #cbd5e1; border-radius: 14px; padding: 18px; margin-bottom: 16px; background: #ffffff; }}
</style>
</head>
<body>
  <div class="container">
    <h1 style="margin:0 0 6px 0;font-size:20px;">EvaluX AI — Evidence Highlights: {html_lib.escape(title)}</h1>
    <p style="margin:0 0 16px 0;font-size:12px;color:#475569;">Read-only rubric evidence rendition. Original submission bytes remain unmodified.</p>
    {notice_block}
    <h2 style="font-size:14px;margin:0 0 10px 0;">Matched Rubric Evidence ({len(highlights)})</h2>
    <ul style="list-style:none;padding:0;margin:0 0 24px 0;">{''.join(legend_items)}</ul>
    <h2 style="font-size:14px;margin:0 0 10px 0;">Document Content</h2>
    {body_html}
  </div>
</body>
</html>"""


def _build_marked_html_from_offsets(text: str, highlights: List[Dict[str, Any]]) -> str:
    spans = sorted(
        [
            hl for hl in highlights
            if isinstance(hl.get("start_offset"), int) and isinstance(hl.get("end_offset"), int)
            and 0 <= hl["start_offset"] < hl["end_offset"] <= len(text)
        ],
        key=lambda x: (x["start_offset"], -(x["end_offset"] - x["start_offset"])),
    )
    parts: List[str] = []
    cursor = 0
    for hl in spans:
        s, e = hl["start_offset"], hl["end_offset"]
        if s < cursor:
            continue
        if s > cursor:
            parts.append(html_lib.escape(text[cursor:s]))
        cls = "hl-yellow" if hl.get("color", "yellow") == "yellow" else "hl-cyan"
        parts.append(
            f"<mark class='{cls}' id='{html_lib.escape(hl['id'])}' title='{html_lib.escape(hl['rubric'])}'>"
            f"{html_lib.escape(text[s:e])}</mark>"
        )
        cursor = e
    if cursor < len(text):
        parts.append(html_lib.escape(text[cursor:]))
    return "".join(parts)


def generate_or_get_submission_highlights(
    submission: Dict[str, Any],
    source_path: Path,
    highlighted_dir: Path,
    assignment: Optional[Dict[str, Any]] = None,
    force: bool = False,
) -> Dict[str, Any]:
    """
    Generate or reuse persisted evidence highlights and highlighted artifact for a submission.
    Never modifies original source bytes and never modifies evaluation marks.
    """
    if not source_path or not source_path.exists():
        raise HighlightGenerationError("Source submission file not found on disk.", status_code=404)

    highlighted_dir.mkdir(parents=True, exist_ok=True)
    safe_sub_id = _safe_id(submission.get("id") or submission.get("reg_no") or source_path.stem)
    manifest_path = highlighted_dir / f"{safe_sub_id}_manifest.json"

    # Guard path containment strictly inside highlighted_dir
    if not manifest_path.resolve().is_relative_to(highlighted_dir.resolve()):
        raise HighlightGenerationError("Unsafe artifact path.", status_code=400)

    original_filename = (
        submission.get("original_filename")
        or submission.get("fileName")
        or submission.get("filename")
        or source_path.name
    )
    ext = Path(original_filename).suffix.lower() or source_path.suffix.lower()
    if ext not in (".pdf", ".docx", ".pptx", ".txt"):
        raise HighlightGenerationError(f"Unsupported format for highlighting: {ext}", status_code=422)

    source_sha256 = _compute_file_sha256(source_path)
    eval_data = submission.get("evaluation") or {}
    evidence_fingerprint = hashlib.sha256(
        json.dumps(
            {
                "criteria": eval_data.get("criteria_scores") or {},
                "activity_type": eval_data.get("activity_type") or (assignment or {}).get("activity_type"),
                "ref": (assignment or {}).get("reference_key", ""),
            },
            sort_keys=True,
        ).encode("utf-8")
    ).hexdigest()

    # Check reusable cached artifact matching both current source file and evaluation evidence
    if not force and manifest_path.exists():
        try:
            manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
            art_path = Path(manifest.get("artifact_path", ""))
            if (
                manifest.get("source_sha256") == source_sha256
                and manifest.get("evidence_fingerprint") == evidence_fingerprint
                and art_path.exists()
                and manifest.get("highlights")
            ):
                manifest["cached"] = True
                return manifest
        except Exception:
            pass

    rubrics = _extract_rubric_specs(submission, assignment)
    now_iso = datetime.now(timezone.utc).isoformat()
    stem = Path(original_filename).stem or safe_sub_id

    artifact_path: Path
    artifact_ext: str
    artifact_mime: str
    preview_pdf_path: Optional[Path] = None
    preview_mode = "structured"
    preview_format = ext.lstrip(".")
    fallback_notice: Optional[str] = None
    extracted_text_out = ""
    slides_meta: Optional[List[Dict[str, Any]]] = None
    final_highlights: List[Dict[str, Any]] = []

    # ------------------------------------------------------------------
    # 1. PDF: PyMuPDF search_for + add_highlight_annot -> annotated PDF
    # ------------------------------------------------------------------
    if ext == ".pdf":
        if pymupdf is None:
            raise HighlightGenerationError("PyMuPDF unavailable.", status_code=500)
        candidates: List[Dict[str, Any]] = []
        full_pages: List[str] = []
        with pymupdf.open(str(source_path)) as doc:
            if doc.is_encrypted or getattr(doc, "needs_pass", False):
                raise HighlightGenerationError("Cannot extract evidence from encrypted PDF.")
            offset_base = 0
            for p_idx, page in enumerate(doc):
                p_text = page.get_text("text") or ""
                full_pages.append(p_text)
                for snip, s_off, e_off in _extract_candidate_passages_from_text(p_text):
                    candidates.append({
                        "text": snip,
                        "page": p_idx + 1,
                        "start_offset": offset_base + s_off,
                        "end_offset": offset_base + e_off,
                    })
                offset_base += len(p_text) + 1
        extracted_text_out = "\n".join(full_pages)
        selected = _score_and_select_evidence(candidates, rubrics)
        if not selected:
            raise HighlightGenerationError(
                "Zero rubric-relevant passages could be extracted from this PDF.", status_code=422
            )

        artifact_ext = "pdf"
        artifact_mime = "application/pdf"
        artifact_path = highlighted_dir / f"{safe_sub_id}_highlighted.pdf"
        final_highlights = _annotate_pdf_bytes(source_path, artifact_path, selected)
        preview_pdf_path = artifact_path
        preview_mode = "pdf"
        preview_format = "annotated-pdf"

    # ------------------------------------------------------------------
    # 2. DOCX: Run-splitting yellow highlights + optional PDF preview
    # ------------------------------------------------------------------
    elif ext == ".docx":
        if docx is None:
            raise HighlightGenerationError("python-docx unavailable.", status_code=500)
        try:
            doc_obj = docx.Document(str(source_path))
        except Exception:
            raise HighlightGenerationError("Corrupt or unreadable DOCX document.", status_code=422)

        para_records: List[Tuple[Any, int, str, int, bool]] = []
        cursor = 0
        text_chunks: List[str] = []
        for p_idx, (para, is_tbl) in enumerate(_iter_docx_body_paragraphs(doc_obj)):
            p_text = para.text or ""
            if p_text.strip():
                para_records.append((para, p_idx, p_text, cursor, is_tbl))
                text_chunks.append(p_text)
                cursor += len(p_text) + 1

        extracted_text_out = "\n".join(text_chunks)
        candidates = []
        for para, p_idx, p_text, base_off, is_tbl in para_records:
            for snip, s_off, e_off in _extract_candidate_passages_from_text(p_text):
                candidates.append({
                    "text": snip,
                    "paragraph_index": p_idx,
                    "para_local_start": s_off,
                    "para_local_end": e_off,
                    "start_offset": base_off + s_off,
                    "end_offset": base_off + e_off,
                    "is_table_cell": is_tbl,
                })

        selected = _score_and_select_evidence(candidates, rubrics)
        if not selected:
            raise HighlightGenerationError(
                "Zero verbatim rubric passages could be matched in this Word document.", status_code=422
            )

        para_lookup = {rec[1]: rec[0] for rec in para_records}
        matched_highlights: List[Dict[str, Any]] = []
        for hl in selected:
            p_idx = hl.get("paragraph_index")
            para = para_lookup.get(p_idx)
            if para is None:
                continue
            full_p_text = para.text or ""
            pos = full_p_text.find(hl["text"])
            if pos == -1:
                continue
            if _highlight_span_in_docx_paragraph(para, pos, pos + len(hl["text"])):
                hl["color"] = "yellow"  # WD_COLOR_INDEX.YELLOW
                matched_highlights.append(hl)

        if not matched_highlights:
            raise HighlightGenerationError(
                "Zero runs could be highlighted in this DOCX document.", status_code=422
            )

        artifact_ext = "docx"
        artifact_mime = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        artifact_path = highlighted_dir / f"{safe_sub_id}_highlighted.docx"
        tmp_docx = artifact_path.with_name(f".{artifact_path.name}.tmp.{os.getpid()}")
        doc_obj.save(str(tmp_docx))
        os.replace(str(tmp_docx), str(artifact_path))

        final_highlights = matched_highlights
        maybe_pdf = highlighted_dir / f"{safe_sub_id}_highlighted_preview.pdf"
        if _convert_office_to_pdf(artifact_path, maybe_pdf):
            preview_pdf_path = maybe_pdf
            preview_mode = "pdf"
            preview_format = "converted-annotated-pdf"
        else:
            preview_mode = "structured"
            preview_format = "docx-structured-fallback"
            fallback_notice = (
                "Server office-to-PDF converter is not installed; displaying extracted paragraph "
                "and table evidence alongside the native highlighted DOCX download."
            )

    # ------------------------------------------------------------------
    # 3. PPTX: Annotated PDF if converter available; else slide-ordered JSON + HTML
    # ------------------------------------------------------------------
    elif ext == ".pptx":
        if pptx is None:
            raise HighlightGenerationError("python-pptx unavailable.", status_code=500)
        try:
            prs = pptx.Presentation(str(source_path))
        except Exception:
            raise HighlightGenerationError("Corrupt or unreadable PPTX presentation.", status_code=422)

        slides_data: List[Dict[str, Any]] = []
        candidates = []
        text_parts: List[str] = []
        cursor = 0

        for s_idx, slide in enumerate(prs.slides, start=1):
            slide_lines: List[str] = []
            for shape in slide.shapes:
                if getattr(shape, "has_text_frame", False) and shape.text_frame:
                    for p in shape.text_frame.paragraphs:
                        t = (p.text or "").strip()
                        if t:
                            slide_lines.append(t)
                elif getattr(shape, "has_table", False) and shape.table:
                    for row in shape.table.rows:
                        cells = [(c.text or "").strip() for c in row.cells if (c.text or "").strip()]
                        if cells:
                            slide_lines.append(" | ".join(cells))

            slide_header = f"--- Slide {s_idx} ---\n"
            slide_body = "\n".join(slide_lines)
            slide_block = slide_header + slide_body
            body_base = cursor + len(slide_header)
            text_parts.append(slide_block)

            for snip, s_off, e_off in _extract_candidate_passages_from_text(slide_body):
                candidates.append({
                    "text": snip,
                    "slide_number": s_idx,
                    "start_offset": body_base + s_off,
                    "end_offset": body_base + e_off,
                })

            slides_data.append({
                "slide_number": s_idx,
                "title": slide_lines[0] if slide_lines else f"Slide {s_idx}",
                "text": slide_body,
                "start_offset": body_base,
                "end_offset": body_base + len(slide_body),
            })
            cursor += len(slide_block) + 2

        extracted_text_out = "\n\n".join(text_parts)
        selected = _score_and_select_evidence(candidates, rubrics)
        if not selected:
            raise HighlightGenerationError(
                "Zero verbatim rubric passages matched inside this PPTX presentation.", status_code=422
            )

        converted_pdf = highlighted_dir / f"{safe_sub_id}_pptx_base.pdf"
        if _find_soffice() and _convert_office_to_pdf(source_path, converted_pdf):
            artifact_ext = "pdf"
            artifact_mime = "application/pdf"
            artifact_path = highlighted_dir / f"{safe_sub_id}_highlighted.pdf"
            final_highlights = _annotate_pdf_bytes(converted_pdf, artifact_path, selected)
            preview_pdf_path = artifact_path
            preview_mode = "pdf"
            preview_format = "converted-annotated-pdf"
            try:
                converted_pdf.unlink(missing_ok=True)
            except Exception:
                pass
        else:
            slides_meta = slides_data
            final_highlights = selected
            artifact_ext = "html"
            artifact_mime = "text/html; charset=utf-8"
            artifact_path = highlighted_dir / f"{safe_sub_id}_highlighted.html"
            body_html = f"<pre class='txt-stage'>{_build_marked_html_from_offsets(extracted_text_out, final_highlights)}</pre>"
            html_out = _render_highlighted_html_artifact(
                original_filename,
                final_highlights,
                body_html,
                format_notice="Slide-ordered PPTX evidence fallback (office-to-PDF converter unavailable on server).",
            )
            _atomic_write_text(artifact_path, html_out)
            preview_mode = "structured"
            preview_format = "pptx-slide-ordered-fallback"
            fallback_notice = (
                "Office-to-PDF converter unavailable on server: displaying slide-ordered transcript "
                "with character offsets and downloadable highlighted HTML rendition."
            )

    # ------------------------------------------------------------------
    # 4. TXT: Exact whitespace & offsets + highlighted HTML artifact
    # ------------------------------------------------------------------
    elif ext == ".txt":
        raw_bytes = source_path.read_bytes()
        try:
            raw_text = raw_bytes.decode("utf-8-sig")
        except UnicodeDecodeError:
            raw_text = raw_bytes.decode("cp1252", errors="replace")

        extracted_text_out = raw_text
        candidates = []
        for snip, s_off, e_off in _extract_candidate_passages_from_text(raw_text, preserve_exact=True):
            candidates.append({
                "text": snip,
                "start_offset": s_off,
                "end_offset": e_off,
            })

        selected = _score_and_select_evidence(candidates, rubrics)
        if not selected:
            raise HighlightGenerationError(
                "Zero verbatim rubric passages matched inside this text file.", status_code=422
            )

        final_highlights = selected
        artifact_ext = "html"
        artifact_mime = "text/html; charset=utf-8"
        artifact_path = highlighted_dir / f"{safe_sub_id}_highlighted.html"
        body_html = f"<pre class='txt-stage'>{_build_marked_html_from_offsets(raw_text, final_highlights)}</pre>"
        html_out = _render_highlighted_html_artifact(original_filename, final_highlights, body_html)
        _atomic_write_text(artifact_path, html_out)
        preview_mode = "structured"
        preview_format = "txt-offsets"

    download_filename = f"{stem}_Highlighted.{artifact_ext}"
    manifest = {
        "status": "success",
        "submission_id": str(submission.get("id") or safe_sub_id),
        "original_filename": original_filename,
        "download_filename": download_filename,
        "artifact_path": str(artifact_path),
        "artifact_ext": artifact_ext,
        "artifact_mime": artifact_mime,
        "preview_pdf_path": str(preview_pdf_path) if preview_pdf_path else None,
        "preview_mode": preview_mode,
        "preview_format": preview_format,
        "fallback_notice": fallback_notice,
        "source_sha256": source_sha256,
        "evidence_fingerprint": evidence_fingerprint,
        "highlight_count": len(final_highlights),
        "highlights": final_highlights,
        "text": extracted_text_out,
        "slides": slides_meta,
        "generated_at": now_iso,
        "cached": False,
    }
    _atomic_write_text(manifest_path, json.dumps(manifest, ensure_ascii=False, indent=2))
    return manifest
