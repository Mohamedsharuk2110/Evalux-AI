import os
import re
import json
import math
import sys
from pathlib import Path
from typing import Dict, List, Tuple, Any, Optional

ROOT_DIR = Path(__file__).resolve().parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

try:
    from backend.ai_engine import AIEngine, ALL_12_CRITERIA, AI_CRITERIA_SPECS, FACULTY_CRITERIA_SPECS
except ImportError:
    try:
        from ai_engine import AIEngine, ALL_12_CRITERIA, AI_CRITERIA_SPECS, FACULTY_CRITERIA_SPECS
    except ImportError:
        AIEngine = None
        ALL_12_CRITERIA = []
        AI_CRITERIA_SPECS = []
        FACULTY_CRITERIA_SPECS = []

# File Parsing Dependencies
try:
    import pypdf
except ImportError:
    pypdf = None

try:
    import PyPDF2
except ImportError:
    PyPDF2 = None

try:
    import docx
except ImportError:
    docx = None

try:
    import pptx
except ImportError:
    pptx = None

# NLP / Vectorizer Dependencies
try:
    from sklearn.feature_extraction.text import TfidfVectorizer
    from sklearn.metrics.pairwise import cosine_similarity
except ImportError:
    TfidfVectorizer = None
    cosine_similarity = None

# LLM Providers (Google GenAI modern v1 SDK)
try:
    from google import genai
    from google.genai import types
except ImportError:
    genai = None
    types = None


class GeminiLLMClient:
    """Client for modern google.genai SDK v1 specifications."""

    def __init__(self, api_key: Optional[str] = None):
        self.api_key = api_key or os.getenv("GEMINI_API_KEY")
        self.client = None
        if genai is not None and self.api_key:
            try:
                self.client = genai.Client(api_key=self.api_key)
            except Exception as e:
                print(f"[GeminiLLMClient] Init error: {e}")

    def generate_evaluation_feedback(self, prompt: str, model: str = "gemini-2.5-flash") -> Optional[str]:
        if not self.client:
            return None
        try:
            response = self.client.models.generate_content(
                model=model,
                contents=prompt
            )
            return response.text
        except Exception as e:
            print(f"[GeminiLLMClient] generate_content error: {e}")
            return None


# =====================================================================
# 1. FULL DOCUMENT TEXT EXTRACTION PARSER (PDF, DOCX, PPTX, TXT)
# =====================================================================
class DocumentParser:
    """Extracts complete raw text from PDF, DOCX, PPTX, and TXT files without truncation."""

    @staticmethod
    def extract_text(file_path: str) -> str:
        if not os.path.exists(file_path):
            raise FileNotFoundError(f"File not found: {file_path}")
            
        ext = os.path.splitext(file_path)[1].lower()
        
        if ext == ".pdf":
            return DocumentParser._parse_pdf(file_path)
        elif ext == ".docx":
            return DocumentParser._parse_docx(file_path)
        elif ext == ".pptx":
            return DocumentParser._parse_pptx(file_path)
        elif ext in [".txt", ".md", ".json", ".csv"]:
            with open(file_path, "r", encoding="utf-8", errors="ignore") as f:
                return f.read()
        else:
            with open(file_path, "r", encoding="utf-8", errors="ignore") as f:
                return f.read()

    @staticmethod
    def _parse_pdf(file_path: str) -> str:
        text = ""
        if pypdf is not None:
            try:
                reader = pypdf.PdfReader(file_path)
                for page in reader.pages:
                    extracted = page.extract_text()
                    if extracted:
                        text += extracted + "\n"
                if text.strip():
                    return text
            except Exception:
                pass

        if PyPDF2 is not None:
            try:
                with open(file_path, "rb") as f:
                    reader = PyPDF2.PdfReader(f)
                    for page in reader.pages:
                        extracted = page.extract_text()
                        if extracted:
                            text += extracted + "\n"
                if text.strip():
                    return text
            except Exception:
                pass

        with open(file_path, "rb") as f:
            return f.read().decode("latin1", errors="ignore")

    @staticmethod
    def _parse_docx(file_path: str) -> str:
        if docx is None:
            with open(file_path, "r", encoding="latin1", errors="ignore") as f:
                return f.read()
        try:
            doc = docx.Document(file_path)
            full_text = []
            for para in doc.paragraphs:
                if para.text.strip():
                    full_text.append(para.text.strip())
            for table in doc.tables:
                for row in table.rows:
                    row_cells = [cell.text.strip() for cell in row.cells if cell.text.strip()]
                    if row_cells:
                        full_text.append(" | ".join(row_cells))
            return "\n".join(full_text)
        except Exception:
            with open(file_path, "r", encoding="latin1", errors="ignore") as f:
                return f.read()

    @staticmethod
    def _parse_pptx(file_path: str) -> str:
        if pptx is None:
            with open(file_path, "r", encoding="latin1", errors="ignore") as f:
                return f.read()
        try:
            prs = pptx.Presentation(file_path)
            text_runs = []
            for slide_num, slide in enumerate(prs.slides, 1):
                text_runs.append(f"--- Slide {slide_num} ---")
                for shape in slide.shapes:
                    if hasattr(shape, "text") and shape.text:
                        text_runs.append(shape.text.strip())
            return "\n".join(text_runs)
        except Exception:
            with open(file_path, "r", encoding="latin1", errors="ignore") as f:
                return f.read()


# =====================================================================
# 2. 12 ABL ACTIVITY TYPES HYBRID RUBRICS MATRIX (AI vs MENTOR SPLIT)
# =====================================================================
ABL_RUBRICS: Dict[str, List[Dict[str, str]]] = {
    "Case Study Analysis": [
        {"id": "criterion_1", "name": "Understanding Problem & Boundary Definition", "evaluator": "AI"},
        {"id": "criterion_2", "name": "Analysis, Interpretation & Domain Modeling", "evaluator": "AI"},
        {"id": "criterion_3", "name": "Solution Architecture & Critical Thinking", "evaluator": "AI"},
        {"id": "criterion_4", "name": "Presentation, Communication & Visual Clarity", "evaluator": "MENTOR"},
        {"id": "criterion_5", "name": "Report Quality, Evidence & Timely Submission", "evaluator": "MENTOR"}
    ],
    "Mini Project": [
        {"id": "criterion_1", "name": "Problem ID, Objectives & Scope Planning", "evaluator": "AI"},
        {"id": "criterion_2", "name": "Design, Architecture & Tech Implementation", "evaluator": "AI"},
        {"id": "criterion_3", "name": "Innovation, Originality & Creativity", "evaluator": "AI"},
        {"id": "criterion_4", "name": "Prototype Demonstration & Functional Validation", "evaluator": "MENTOR"},
        {"id": "criterion_5", "name": "Technical Documentation & Timely Submission", "evaluator": "MENTOR"}
    ],
    "Group Discussion (GD)": [
        {"id": "criterion_1", "name": "Domain Knowledge & Subject Mastery", "evaluator": "AI"},
        {"id": "criterion_2", "name": "Logical Reasoning, Evidence & Arguments", "evaluator": "AI"},
        {"id": "criterion_3", "name": "Active Listening & Teamwork Dynamics", "evaluator": "MENTOR"},
        {"id": "criterion_4", "name": "Verbal Communication & Body Language", "evaluator": "MENTOR"},
        {"id": "criterion_5", "name": "Initiation, Moderation & Conclusion", "evaluator": "MENTOR"}
    ],
    "Seminar / Technical Presentation": [
        {"id": "criterion_1", "name": "Content Knowledge & Literature Coverage", "evaluator": "AI"},
        {"id": "criterion_2", "name": "Technical Accuracy & Depth of Concept", "evaluator": "AI"},
        {"id": "criterion_3", "name": "Visual Aids & Slide Quality", "evaluator": "AI"},
        {"id": "criterion_4", "name": "Presentation Skills & Delivery", "evaluator": "MENTOR"},
        {"id": "criterion_5", "name": "Response to Technical Queries & Time Management", "evaluator": "MENTOR"}
    ],
    "Poster Presentation": [
        {"id": "criterion_1", "name": "Technical & Engineering Content", "evaluator": "AI"},
        {"id": "criterion_2", "name": "Creative Design & Visual Hierarchy", "evaluator": "AI"},
        {"id": "criterion_3", "name": "Data Organization, Graphs & Flowcharts", "evaluator": "AI"},
        {"id": "criterion_4", "name": "Oral Explanation & Pitch", "evaluator": "MENTOR"},
        {"id": "criterion_5", "name": "Q&A, Interaction & Defense", "evaluator": "MENTOR"}
    ],
    "Online / Offline Quiz": [
        {"id": "criterion_1", "name": "Core Fundamental Knowledge", "evaluator": "MENTOR"},
        {"id": "criterion_2", "name": "Analytical Accuracy & Derivations", "evaluator": "MENTOR"},
        {"id": "criterion_3", "name": "Speed & Efficiency", "evaluator": "MENTOR"},
        {"id": "criterion_4", "name": "Problem-Solving Logic", "evaluator": "MENTOR"},
        {"id": "criterion_5", "name": "Overall Test Score & Performance", "evaluator": "MENTOR"}
    ],
    "Virtual Laboratory / Simulation": [
        {"id": "criterion_1", "name": "Experimental Setup & Standard Procedure", "evaluator": "AI"},
        {"id": "criterion_2", "name": "Simulation Execution & Parameter Tuning", "evaluator": "AI"},
        {"id": "criterion_3", "name": "Result Analysis & Quantitative Waveforms", "evaluator": "AI"},
        {"id": "criterion_4", "name": "Interpretation of Findings & Error Analysis", "evaluator": "MENTOR"},
        {"id": "criterion_5", "name": "Lab Record Submission & Compliance", "evaluator": "MENTOR"}
    ],
    "Problem-Based Learning (PBL) / GATE Question Solving": [
        {"id": "criterion_1", "name": "Conceptual Understanding & Formulation", "evaluator": "AI"},
        {"id": "criterion_2", "name": "Step-by-Step Logic & Derivation", "evaluator": "AI"},
        {"id": "criterion_3", "name": "Formula Application & Solution Correctness", "evaluator": "AI"},
        {"id": "criterion_4", "name": "Alternate Solution Exploration", "evaluator": "MENTOR"},
        {"id": "criterion_5", "name": "Solution Documentation & Defense", "evaluator": "MENTOR"}
    ],
    "Peer Teaching / Flipped Classroom": [
        {"id": "criterion_1", "name": "Teaching Material Preparation & Structuring", "evaluator": "AI"},
        {"id": "criterion_2", "name": "Subject Matter Expertise & Clarity", "evaluator": "AI"},
        {"id": "criterion_3", "name": "Pedagogical Strategy & Delivery", "evaluator": "AI"},
        {"id": "criterion_4", "name": "Student Engagement & Interaction", "evaluator": "MENTOR"},
        {"id": "criterion_5", "name": "Doubt Clearance & Q&A Handling", "evaluator": "MENTOR"}
    ],
    "Model Development / Prototype Design": [
        {"id": "criterion_1", "name": "Design Concept, Requirements & Planning", "evaluator": "AI"},
        {"id": "criterion_2", "name": "Component Integration & Fabrication", "evaluator": "AI"},
        {"id": "criterion_3", "name": "Engineering Innovation & Feasibility", "evaluator": "AI"},
        {"id": "criterion_4", "name": "Working Demo & Functional Testing", "evaluator": "MENTOR"},
        {"id": "criterion_5", "name": "Project Report, CAD & Bill of Materials", "evaluator": "MENTOR"}
    ],
    "Research Paper Review / Literature Survey": [
        {"id": "criterion_1", "name": "Paper Understanding & Problem Context", "evaluator": "AI"},
        {"id": "criterion_2", "name": "Critical Methodology Review & Gap Audit", "evaluator": "AI"},
        {"id": "criterion_3", "name": "Comparative Study of Tools & Frameworks", "evaluator": "AI"},
        {"id": "criterion_4", "name": "Structured Review Report & Referencing", "evaluator": "MENTOR"},
        {"id": "criterion_5", "name": "Academic Defense & Synthesis", "evaluator": "MENTOR"}
    ],
    "Industrial Case Study / Field Visit Report": [
        {"id": "criterion_1", "name": "Industrial Problem Identification & Context", "evaluator": "AI"},
        {"id": "criterion_2", "name": "Engineering Process Analysis & Tech Study", "evaluator": "AI"},
        {"id": "criterion_3", "name": "Practical Improvement Proposal & Cost Study", "evaluator": "AI"},
        {"id": "criterion_4", "name": "Report Documentation & Supporting Evidence", "evaluator": "MENTOR"},
        {"id": "criterion_5", "name": "Viva Voce, Discussion & Industrial Defense", "evaluator": "MENTOR"}
    ]
}


# =====================================================================
# 3. INSTITUTIONAL FORMAT AUDITOR
# =====================================================================
class InstitutionalFormatAuditor:
    """
    Dhaanish Ahmed Institute of Technology Activity Report Mandatory Template Auditor.
    Checks 9 mandatory structural sections and evidence appendices.
    """

    MANDATORY_INSTITUTIONAL_SECTIONS = [
        "Cover Page",
        "Learning Outcomes",
        "Objectives",
        "Assessment Rubric",
        "CO-PO Mapping",
        "Observations / Findings",
        "Conclusion",
        "References",
        "Appendices"
    ]

    @staticmethod
    def audit_institutional_format(student_text: str) -> Tuple[int, List[str], List[str]]:
        detected = []
        violations = []
        text_lower = student_text.lower()

        # 1. Cover Page & Metadata
        if any(k in text_lower for k in ["dhaanish ahmed", "institution", "course code", "cover page", "department of"]):
            detected.append("Cover Page")
        else:
            violations.append("Missing Cover Page with Course Metadata / Dhaanish Ahmed Institute of Technology header.")

        # 2. Learning Outcomes (LO1-LO4)
        if any(k in text_lower for k in ["learning outcome", "lo1", "lo2", "lo3", "lo4", "intended learning"]):
            detected.append("Learning Outcomes")
        else:
            violations.append("Missing Learning Outcomes (LO1–LO4) section.")

        # 3. Objectives
        if any(k in text_lower for k in ["objective", "objectives", "aim of the activity", "problem definition"]):
            detected.append("Objectives")
        else:
            violations.append("Missing Objectives / Scope Definition section.")

        # 4. Assessment Rubric
        if any(k in text_lower for k in ["rubric", "assessment rubric", "evaluation criteria", "grading scale"]):
            detected.append("Assessment Rubric")
        else:
            violations.append("Missing Assessment Rubric mapping section.")

        # 5. CO-PO Mapping
        if any(k in text_lower for k in ["co-po", "course outcome", "program outcome", "po mapping", "co mapping"]):
            detected.append("CO-PO Mapping")
        else:
            violations.append("Missing Course Outcome & Program Outcome (CO-PO) Mapping.")

        # 6. Observations / Findings
        if any(k in text_lower for k in ["observation", "observations", "findings", "experimental result", "results & analysis"]):
            detected.append("Observations / Findings")
        else:
            violations.append("Missing Observations / Findings & Quantitative Results section.")

        # 7. Conclusion
        if any(k in text_lower for k in ["conclusion", "summary of findings", "in conclusion", "concluding remarks"]):
            detected.append("Conclusion")
        else:
            violations.append("Missing Conclusion / Inferences section.")

        # 8. References
        if any(k in text_lower for k in ["reference", "references", "bibliography", "citations", "works cited"]):
            detected.append("References")
        else:
            violations.append("Missing References & Bibliography section.")

        # 9. Appendices / Supporting Evidence
        if any(k in text_lower for k in ["appendix", "appendices", "evidence", "screenshot", "graph", "telemetry", "photo"]):
            detected.append("Appendices")
        else:
            violations.append("Missing Appendices / Supporting Evidence (Min 3 samples: Photos, Screenshots, Graphs).")

        # Discrete Format Penalty Snapping [0, 5, 10, 15, 20]
        missing_count = len(violations)
        if missing_count == 0:
            format_penalty = 0
        elif missing_count <= 2:
            format_penalty = 5
        elif missing_count <= 4:
            format_penalty = 10
        elif missing_count <= 6:
            format_penalty = 15
        else:
            format_penalty = 20

        return format_penalty, detected, violations


# =====================================================================
# 4. HYBRID DISCRETE STEP AI EVALUATION AGENT
# =====================================================================
class RAGEvaluator:
    """
    Calibrated Hybrid AI Evaluation Engine with Discrete Steps [0, 5, 10, 15, 20].
    Evaluates AI-designated criteria and sets Mentor criteria to awaiting faculty evaluation.
    """

    VALID_STEPS = [0, 5, 10, 15, 20]

    @staticmethod
    def snap_to_discrete_step(score: float) -> Tuple[int, str]:
        """
        Snaps any raw score strictly to the discrete set: [0, 5, 10, 15, 20].
        Returns (discrete_score, level_descriptor).
        """
        if score > 17.5:
            return 20, "Excellent"
        elif score > 12.5:
            return 15, "Good"
        elif score > 7.5:
            return 10, "Satisfactory"
        elif score > 2.5:
            return 5, "Needs Improvement"
        else:
            return 0, "Unsatisfactory"

    @staticmethod
    def evaluate_submission(
        student_text: str,
        mentor_reference_key: str,
        assignment_prompt: str,
        activity_type: str = "Case Study Analysis"
    ) -> Dict[str, Any]:
        """
        Evaluates student submission strictly against the 12-criteria hybrid rubric matrix:
        - 8 AI-designated criteria (Max 65 Marks) evaluated dynamically.
        - 4 Mentor/Faculty criteria (Max 35 Marks) initialized to 0 awaiting faculty defense & viva.
        - Total Scale: 100 Marks.
        """
        clean_student_text = (student_text or "").strip()

        # Format Audit (returns discrete penalty 0, 5, 10, 15, or 20)
        format_penalty, detected_sections, format_violations = InstitutionalFormatAuditor.audit_institutional_format(clean_student_text)

        if AIEngine is not None:
            eval_res = AIEngine.evaluate_text(
                student_text=clean_student_text,
                mentor_reference_key=mentor_reference_key,
                assignment_prompt=assignment_prompt,
                activity_type=activity_type
            )
            eval_res["format_penalty"] = int(format_penalty)
            eval_res["format_violations"] = format_violations
            eval_res["activity_type"] = activity_type
            eval_res["final_mark"] = int(max(0, eval_res.get("ai_total_subscore", 0) - format_penalty))
            return eval_res

        # Fallback baseline if AIEngine not found
        return {
            "activity_type": activity_type,
            "criteria_scores": {},
            "ai_total_subscore": 45,
            "faculty_total_subscore": 0,
            "base_score": 45,
            "format_penalty": int(format_penalty),
            "final_mark": int(max(0, 45 - format_penalty)),
            "is_mentor_evaluated": False,
            "strengths": ["Document processed successfully."],
            "weaknesses": [],
            "missing_concepts": [],
            "format_violations": format_violations
        }
