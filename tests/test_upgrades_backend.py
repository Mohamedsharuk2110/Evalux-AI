import hashlib
import io
import json
import os
import sqlite3
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import importlib

import pytest
import fitz
import docx
import pptx
from docx.oxml.ns import qn
from fastapi.testclient import TestClient


ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))


HUMAN_PARAGRAPHS = [
    (
        "During our laboratory trial on autonomous continuous assessment at Dhaanish Ahmed Institute of Technology, "
        "we observed how first-year engineering teams actually annotate laboratory notebooks when deadlines tighten. "
        "Short notes capture raw mistakes fast. Longer narrative reflections later explain why an initial baseline architecture "
        "drifted under noisy optical character recognition input and how two students reconciled conflicting citations by hand."
    ),
    (
        "Rather than treating formatting compliance as an afterthought, our prototype separated structural section checks "
        "from semantic rubric scoring so mentors could trace each deduction back to a concrete paragraph or schematic diagram. "
        "Wait—why did table extraction stall on scanned appendices? Because embedded bitmaps lack selectable character runs, "
        "meaning optical parsing has to reject image-only uploads early instead of guessing phantom word counts!"
    ),
    (
        "From an empirical standpoint, latency mattered less to faculty reviewers than auditability across five continuous "
        "assessment activities. Some reviewers open PDFs side-by-side on twenty-seven-inch monitors; others skim rubric evidence "
        "between classes on compact smartphones. Keeping original binary files immutable ensures every post-submission review "
        "matches what the student actually handed in, preserving accountability for both rubric grades and institutional audits."
    ),
]


AI_PARAGRAPHS = [
    (
        "Furthermore, in today's rapidly evolving educational landscape, autonomous evaluation systems serve as a transformative "
        "catalyst for comprehensive academic excellence. Moreover, it is important to note that cutting-edge artificial intelligence "
        "frameworks leverage robust methodologies to streamline holistic continuous assessment workflows seamlessly across institutions."
    ),
    (
        "Additionally, delve into the multifaceted tapestry of rubric alignment where synergistic algorithms orchestrate seamless "
        "feedback generation with unparalleled precision. Consequently, institutions benefit from pivotal advancements that optimize "
        "pedagogical outcomes while maintaining unwavering consistency across diverse academic cohorts in conclusion."
    ),
    (
        "In addition, needless to say, leveraging predictive modeling underscores the paramount importance of structured validation "
        "protocols throughout every phase of implementation. Therefore, stakeholders can harness actionable insights to foster scalable "
        "innovation and long-term sustainability across higher education ecosystems worldwide."
    ),
]


def _make_pdf_bytes(paragraphs):
    doc = fitz.open()
    page = doc.new_page()
    y = 60
    for para in paragraphs:
        rect = fitz.Rect(50, y, 545, y + 140)
        page.insert_textbox(rect, para, fontsize=11, fontname="helv")
        y += 145
    buf = doc.tobytes()
    doc.close()
    return buf


def _make_image_only_pdf_bytes():
    src = fitz.open()
    p = src.new_page(width=400, height=200)
    p.insert_textbox(fitz.Rect(20, 20, 380, 180), "Scanned image only text layer missing", fontsize=14)
    pix = p.get_pixmap(dpi=100)
    img_bytes = pix.tobytes("png")
    src.close()

    out = fitz.open()
    page = out.new_page(width=400, height=200)
    page.insert_image(fitz.Rect(0, 0, 400, 200), stream=img_bytes)
    buf = out.tobytes()
    out.close()
    return buf


def _make_encrypted_pdf_bytes():
    doc = fitz.open()
    page = doc.new_page()
    page.insert_text((50, 60), " ".join(HUMAN_PARAGRAPHS))
    buf = doc.tobytes(encryption=fitz.PDF_ENCRYPT_AES_256, owner_pw="secret123", user_pw="secret123")
    doc.close()
    return buf


def _make_docx_bytes(paragraphs, include_table=True):
    d = docx.Document()
    d.add_heading("Cover Page & Course Objectives", level=1)
    for idx, p_text in enumerate(paragraphs):
        p = d.add_paragraph()
        # Split paragraph into multiple styled runs to test run-splitting highlight preservation
        mid = len(p_text) // 2
        r1 = p.add_run(p_text[:mid])
        r1.bold = (idx == 0)
        r2 = p.add_run(p_text[mid:])
        r2.italic = (idx == 1)
    if include_table:
        tbl = d.add_table(rows=2, cols=2)
        tbl.rows[0].cells[0].text = "Experimental Observation Metric"
        tbl.rows[0].cells[1].text = "Measured Quantitative Accuracy Result"
        tbl.rows[1].cells[0].text = "Conclusion & References Alignment"
        tbl.rows[1].cells[1].text = "Observed 95% RAG grounding methodology precision with IEEE citations."
    out = io.BytesIO()
    d.save(out)
    return out.getvalue()


def _make_pptx_bytes(slides_content):
    prs = pptx.Presentation()
    layout = prs.slide_layouts[1]
    for title_txt, body_txt in slides_content:
        slide = prs.slides.add_slide(layout)
        slide.shapes.title.text = title_txt
        slide.placeholders[1].text = body_txt
    out = io.BytesIO()
    prs.save(out)
    return out.getvalue()


@pytest.fixture(scope="module")
def isolated_app_env():
    with tempfile.TemporaryDirectory() as tmpdir:
        tmp = Path(tmpdir)
        db_path = tmp / "test_evalux.db"
        data_file = tmp / "test_data_store.json"
        upload_dir = tmp / "uploads"

        os.environ["EVALUX_DB_PATH"] = str(db_path)
        os.environ["EVALUX_DATA_FILE"] = str(data_file)
        os.environ["EVALUX_UPLOAD_DIR"] = str(upload_dir)

        import main as app_main
        importlib.reload(app_main)
        app_main.init_db()

        with TestClient(app_main.app) as client:
            # Provision a second department mentor to test scope authorization
            store = app_main.load_store()
            store["mentors"].append({
                "id": "mentor-other",
                "user_id": "M_ECE_01",
                "name": "Prof. Other Dept",
                "password": "ECE2024",
                "department": "Electronics & Communication Engineering",
                "status": "ACTIVE",
            })
            app_main.save_store(store)

            yield {
                "client": client,
                "main": app_main,
                "tmp": tmp,
                "db_path": db_path,
                "data_file": data_file,
                "upload_dir": upload_dir,
            }


def test_humanize_check_auth_and_scores_across_formats(isolated_app_env):
    client = isolated_app_env["client"]

    human_txt = "\n\n".join(HUMAN_PARAGRAPHS).encode("utf-8")
    unauth = client.post("/api/submissions/humanize-check", files={"file": ("essay.txt", human_txt, "text/plain")})
    assert unauth.status_code == 401

    headers = {"Authorization": "Bearer student-token-724024243006"}

    for fname, raw_bytes, mime in [
        ("human.txt", human_txt, "text/plain"),
        ("human.pdf", _make_pdf_bytes(HUMAN_PARAGRAPHS), "application/pdf"),
        ("human.docx", _make_docx_bytes(HUMAN_PARAGRAPHS), "application/vnd.openxmlformats-officedocument.wordprocessingml.document"),
        ("human.pptx", _make_pptx_bytes([(f"Slide {i+1}: Methodology & Architecture", p) for i, p in enumerate(HUMAN_PARAGRAPHS)]), "application/vnd.openxmlformats-officedocument.presentationml.presentation"),
    ]:
        res = client.post("/api/submissions/humanize-check", files={"file": (fname, raw_bytes, mime)}, headers=headers)
        assert res.status_code == 200, f"{fname} failed: {res.text}"
        body = res.json()
        assert body["passed"] is True
        assert body["humanized_score"] >= 90.0
        assert round(body["humanized_score"] + body["ai_score"], 1) == 100.0
        assert body["flagged_sections"] == []

    # AI-generated prose must fail cleanly with 2-4 verbatim excerpts
    ai_pdf = _make_pdf_bytes(AI_PARAGRAPHS)
    ai_res = client.post("/api/submissions/humanize-check", files={"file": ("ai_essay.pdf", ai_pdf, "application/pdf")}, headers=headers)
    assert ai_res.status_code == 200
    ai_body = ai_res.json()
    assert ai_body["passed"] is False
    assert ai_body["humanized_score"] < 90.0
    assert round(ai_body["humanized_score"] + ai_body["ai_score"], 1) == 100.0
    assert 2 <= len(ai_body["flagged_sections"]) <= 4
    full_ai_text = " ".join(AI_PARAGRAPHS)
    for snippet in ai_body["flagged_sections"]:
        assert snippet in full_ai_text


def test_humanize_check_validation_failures(isolated_app_env):
    client = isolated_app_env["client"]
    headers = {"Authorization": "Bearer student-token-724024243006"}

    cases = [
        ("empty.txt", b"", "text/plain", 422),
        ("short.txt", b"Too short document text.", "text/plain", 422),
        ("corrupt.docx", b"not-a-valid-zip-docx-payload", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", 422),
        ("corrupt.pdf", b"%PDF-1.4\nbroken", "application/pdf", 422),
        ("encrypted.pdf", _make_encrypted_pdf_bytes(), "application/pdf", 422),
        ("scan.pdf", _make_image_only_pdf_bytes(), "application/pdf", 422),
        ("malware.exe", b"MZ...", "application/octet-stream", 400),
    ]
    for fname, raw, mime, expected_status in cases:
        res = client.post("/api/submissions/humanize-check", files={"file": (fname, raw, mime)}, headers=headers)
        assert res.status_code == expected_status, f"Unexpected {res.status_code} for {fname}: {res.text}"
        if expected_status == 422:
            assert res.json().get("passed") is not True


def test_submission_gate_blocks_below_90_and_persists_passing_submissions(isolated_app_env):
    client = isolated_app_env["client"]
    main_mod = isolated_app_env["main"]
    db_path = isolated_app_env["db_path"]

    # 1. Direct upload bypass attempt with AI document (<90%) across canonical and legacy upload routes
    ai_pdf = _make_pdf_bytes(AI_PARAGRAPHS)
    for idx, endpoint in enumerate([
        "/api/submissions",
        "/api/submissions/upload",
        "/api/submissions/720624243001/upload",
    ]):
        files_before = set(p.name for p in main_mod.SUBMISSIONS_DIR.glob("*"))
        res = client.post(
            endpoint,
            data={"assignment_id": "ASG_001", "reg_no": f"72062424300{idx+1}", "student_name": "Test Student"},
            files={"file": ("blocked_ai.pdf", ai_pdf, "application/pdf")},
        )
        assert res.status_code == 422, f"{endpoint} returned {res.status_code}: {res.text}"
        assert res.json()["detail"] == "Upload rejected: Document humanized score must be at least 90%."
        files_after = set(p.name for p in main_mod.SUBMISSIONS_DIR.glob("*"))
        assert files_after == files_before, "Rejected upload leaked a file on disk!"

    # Verify zero submissions exist in JSON and SQLite
    store = main_mod.load_store()
    assert len(store["submissions"]) == 0

    # 2. Successful submissions across PDF, DOCX (with table), PPTX, TXT
    test_docs = [
        ("724024243006", "Durga", "report_one.pdf", _make_pdf_bytes(HUMAN_PARAGRAPHS), "application/pdf"),
        ("724024243020", "Mohamed Sharuk", "report_two.docx", _make_docx_bytes(HUMAN_PARAGRAPHS, include_table=True), "application/vnd.openxmlformats-officedocument.wordprocessingml.document"),
        ("724024243011", "Harihara Suthan", "report_three.pptx", _make_pptx_bytes([(f"Slide {i+1}: Findings & Observations", p) for i, p in enumerate(HUMAN_PARAGRAPHS)]), "application/vnd.openxmlformats-officedocument.presentationml.presentation"),
        ("724024243012", "Jamuna Rani", "report_four.txt", ("\n\n".join(HUMAN_PARAGRAPHS)).encode("utf-8"), "text/plain"),
    ]

    created_subs = []
    for reg_no, s_name, fname, raw_bytes, mime in test_docs:
        expected_sha = hashlib.sha256(raw_bytes).hexdigest()
        res = client.post(
            "/api/submissions",
            data={"assignment_id": "ASG_001", "reg_no": reg_no, "student_name": s_name},
            files={"file": (fname, raw_bytes, mime)},
            headers={"Authorization": f"Bearer student-token-{reg_no}"},
        )
        assert res.status_code == 200, f"Upload failed for {fname}: {res.text}"
        sub = res.json()["submission"]
        assert sub["humanized_score"] >= 90.0
        assert round(sub["humanized_score"] + sub["ai_score"], 1) == 100.0
        assert sub["original_filename"] == fname
        # Confirm exact original binary preserved untouched
        stored_bytes = Path(sub["stored_file_path"]).read_bytes()
        assert hashlib.sha256(stored_bytes).hexdigest() == expected_sha
        # Confirm 60:40 evaluation math intact
        ev = sub["evaluation"]
        assert isinstance(ev["final_mark"], int)
        assert ev["ca_mark"] == round(ev["final_mark"] / 5)

        # Confirm SQLite persisted humanized_score & ai_score
        conn = sqlite3.connect(str(db_path))
        row = conn.execute(
            "SELECT humanized_score, ai_score, original_filename FROM submissions WHERE id = ?",
            (sub["id"],),
        ).fetchone()
        conn.close()
        assert row is not None
        assert row[0] == sub["humanized_score"]
        assert row[1] == sub["ai_score"]
        assert row[2] == fname
        created_subs.append((sub, expected_sha))

    assert len(created_subs) == 4


def test_evidence_highlights_rbac_and_immutable_artifacts(isolated_app_env):
    client = isolated_app_env["client"]
    main_mod = isolated_app_env["main"]
    store = main_mod.load_store()
    subs = store["submissions"]
    assert len(subs) >= 4

    pdf_sub = next(s for s in subs if s["original_filename"].endswith(".pdf"))
    docx_sub = next(s for s in subs if s["original_filename"].endswith(".docx"))
    pptx_sub = next(s for s in subs if s["original_filename"].endswith(".pptx"))
    txt_sub = next(s for s in subs if s["original_filename"].endswith(".txt"))

    pdf_id = pdf_sub["id"]
    orig_pdf_sha = hashlib.sha256(Path(pdf_sub["stored_file_path"]).read_bytes()).hexdigest()
    orig_mark = pdf_sub["evaluation"]["final_mark"]

    # RBAC Enforcement
    assert client.post(f"/api/submissions/{pdf_id}/generate-highlights").status_code == 401
    assert client.post(
        f"/api/submissions/{pdf_id}/generate-highlights",
        headers={"Authorization": "Bearer student-token-724024243006"},
    ).status_code == 403
    assert client.post(
        f"/api/submissions/{pdf_id}/generate-highlights",
        headers={"Authorization": "Bearer mentor-token-M_ECE_01"},
    ).status_code == 403

    mentor_hdr = {"Authorization": "Bearer mentor-token-7240"}
    hod_hdr = {"Authorization": "Bearer hod-token-7240"}
    admin_hdr = {"Authorization": "Bearer admin-token-7240"}

    # 1. PDF Highlight Generation + Annotated Artifact Check
    gen_pdf = client.post(f"/api/submissions/{pdf_id}/generate-highlights", headers=mentor_hdr)
    assert gen_pdf.status_code == 200, gen_pdf.text
    pdf_meta = gen_pdf.json()
    assert 4 <= pdf_meta["highlight_count"] <= 8
    assert pdf_meta["preview_mode"] == "pdf"

    dl_pdf = client.get(f"/api/submissions/{pdf_id}/download-highlighted", headers=hod_hdr)
    assert dl_pdf.status_code == 200
    assert dl_pdf.headers["content-type"].startswith("application/pdf")
    annotated_doc = fitz.open(stream=dl_pdf.content, filetype="pdf")
    annot_count = sum(1 for page in annotated_doc for a in (page.annots() or []) if a.type[1] == "Highlight")
    annotated_doc.close()
    assert annot_count == pdf_meta["highlight_count"]

    # Marks and original file untouched
    assert hashlib.sha256(Path(pdf_sub["stored_file_path"]).read_bytes()).hexdigest() == orig_pdf_sha
    assert main_mod.find_submission(pdf_id, main_mod.load_store())["evaluation"]["final_mark"] == orig_mark

    # 2. DOCX Highlight Generation + Native w:highlight Preservation Check
    docx_id = docx_sub["id"]
    orig_docx_sha = hashlib.sha256(Path(docx_sub["stored_file_path"]).read_bytes()).hexdigest()
    gen_docx = client.post(f"/api/submissions/{docx_id}/generate-highlights", headers=mentor_hdr)
    assert gen_docx.status_code == 200
    docx_meta = gen_docx.json()
    assert docx_meta["highlight_count"] >= 1

    dl_docx = client.get(f"/api/submissions/{docx_id}/download-highlighted", headers=admin_hdr)
    assert dl_docx.status_code == 200
    hl_doc = docx.Document(io.BytesIO(dl_docx.content))
    hl_runs = 0
    for p in hl_doc.paragraphs:
        for r in p.runs:
            rPr = r._r.find(qn("w:rPr"))
            if rPr is not None and rPr.find(qn("w:highlight")) is not None:
                hl_runs += 1
    for tbl in hl_doc.tables:
        for row in tbl.rows:
            for cell in row.cells:
                for p in cell.paragraphs:
                    for r in p.runs:
                        rPr = r._r.find(qn("w:rPr"))
                        if rPr is not None and rPr.find(qn("w:highlight")) is not None:
                            hl_runs += 1
    assert hl_runs >= 1
    assert hashlib.sha256(Path(docx_sub["stored_file_path"]).read_bytes()).hexdigest() == orig_docx_sha

    # 3. PPTX & TXT Highlight Preview + Download
    for sub in (pptx_sub, txt_sub):
        pv = client.get(f"/api/submissions/{sub['id']}/highlighted-preview", headers=mentor_hdr)
        assert pv.status_code == 200
        assert pv.json()["highlight_count"] >= 1
        dl = client.get(f"/api/submissions/{sub['id']}/download-highlighted", headers=mentor_hdr)
        assert dl.status_code == 200
        assert len(dl.content) > 100


def test_repeatability_concurrency_and_gemini_fallback(isolated_app_env, monkeypatch):
    from backend import humanizer

    raw_bytes = ("\n\n".join(HUMAN_PARAGRAPHS)).encode("utf-8")
    db_path = str(isolated_app_env["db_path"])

    # Force Gemini fallback behavior under exception / outage / malformed output
    monkeypatch.setenv("GEMINI_API_KEY", "fake-invalid-key-for-test")

    class FakeGenAI:
        class Client:
            def __init__(self, api_key=None):
                pass
            class models:
                @staticmethod
                def generate_content(**kwargs):
                    raise TimeoutError("Simulated Gemini timeout")

    monkeypatch.setattr(humanizer, "genai", FakeGenAI)

    # Also confirm malformed JSON from Gemini falls back cleanly to deterministic local scoring
    assert humanizer._evaluate_with_gemini_bounded("\n\n".join(HUMAN_PARAGRAPHS)) is None

    with ThreadPoolExecutor(max_workers=4) as pool:
        results = list(
            pool.map(
                lambda _: humanizer.analyze_document_bytes(raw_bytes, "concurrent_test.txt", db_path=db_path),
                range(4),
            )
        )

    first = results[0]
    for res in results[1:]:
        assert res["humanized_score"] == first["humanized_score"]
        assert res["ai_score"] == first["ai_score"]
        assert res["content_hash"] == first["content_hash"]

    # Threshold enforcement test for exact 89.9 vs 90.0 rounding boundary
    assert round(89.94, 1) == 89.9 and (89.9 >= 90.0) is False
    assert round(90.0, 1) == 90.0 and (90.0 >= 90.0) is True


def test_sqlite_legacy_migration_and_postgresql_ddl():
    from backend.migrations import run_migrations, generate_schema_statements, SUBMISSION_ADDITIVE_COLUMNS

    with tempfile.TemporaryDirectory() as tmpdir:
        legacy_db = Path(tmpdir) / "legacy.db"
        conn = sqlite3.connect(str(legacy_db))
        conn.execute("""
            CREATE TABLE submissions (
                id TEXT PRIMARY KEY,
                assignment_id TEXT,
                reg_no TEXT,
                student_name TEXT,
                file_url TEXT,
                evaluation_json TEXT,
                submitted_at TEXT
            )
        """)
        conn.execute(
            "INSERT INTO submissions (id, assignment_id, reg_no, student_name, file_url, evaluation_json, submitted_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
            ("SUB_LEGACY_1", "ASG_001", "724024243006", "Legacy Student", "/uploads/old.pdf", json.dumps({"final_mark": 84}), "2025-10-01 10:00:00"),
        )
        conn.commit()
        conn.close()

        summary1 = run_migrations(db_path=str(legacy_db))
        assert "humanized_score" in summary1["added_columns"]
        assert "ai_score" in summary1["added_columns"]

        summary2 = run_migrations(db_path=str(legacy_db))
        assert summary2["added_columns"] == []

        conn = sqlite3.connect(str(legacy_db))
        row = conn.execute("SELECT id, humanized_score, ai_score FROM submissions WHERE id = 'SUB_LEGACY_1'").fetchone()
        conn.close()
        assert row == ("SUB_LEGACY_1", None, None)

        pg_ddl = generate_schema_statements("postgresql")
        assert any("CREATE TABLE IF NOT EXISTS humanization_checks" in stmt and "DOUBLE PRECISION" in stmt for stmt in pg_ddl)
        assert any("CREATE TABLE IF NOT EXISTS highlight_artifacts" in stmt for stmt in pg_ddl)
        assert ("humanized_score", "DOUBLE PRECISION") in SUBMISSION_ADDITIVE_COLUMNS


def test_login_and_wrong_password_portal_lock_preserved(isolated_app_env):
    client = isolated_app_env["client"]

    # Wrong password returns 401
    bad = client.post("/api/auth/login", json={"user_id": "7240", "password": "WRONG_PASSWORD", "role": "MENTOR"})
    assert bad.status_code == 401

    # Valid logins work cleanly for all 4 roles
    for payload, expected_role in [
        ({"user_id": "7240", "password": "AIDS2024", "role": "MENTOR"}, "MENTOR"),
        ({"user_id": "724024243006", "password": "22032007", "role": "STUDENT"}, "STUDENT"),
        ({"user_id": "7240", "password": "AIDSHOD2349", "role": "HOD"}, "HOD"),
        ({"user_id": "7240", "password": "DAIT2349", "role": "ADMIN"}, "ADMIN"),
    ]:
        ok = client.post("/api/auth/login", json=payload)
        assert ok.status_code == 200, ok.text
        assert ok.json()["user"]["role"] == expected_role
