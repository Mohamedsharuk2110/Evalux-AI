import os
import re
import json
import html
import time
import uuid
import csv
import io
import sys
import shutil
import hashlib
import sqlite3
import subprocess
from pathlib import Path
from datetime import datetime, timezone, timedelta
from typing import Optional, List, Dict, Any
from contextlib import asynccontextmanager

from fastapi import FastAPI, APIRouter, HTTPException, UploadFile, File, Form, Depends, Header
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import StreamingResponse, FileResponse, JSONResponse
from pydantic import BaseModel, Field

# Ensure Root Directory is in sys.path for robust imports across environments
BASE_DIR = Path(__file__).resolve().parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

from evaluator import RAGEvaluator, DocumentParser, ABL_RUBRICS, GeminiLLMClient, InstitutionalFormatAuditor
from backend.migrations import (
    run_migrations,
    upsert_submission_row,
    delete_submission_row,
    list_submission_rows,
    resolve_db_target,
)
from backend.humanizer import (
    analyze_document_bytes,
    HumanizationValidationError,
    REJECTION_DETAIL,
    ANALYZER_VERSION,
)
from backend.highlighter import (
    generate_or_get_submission_highlights,
    HighlightGenerationError,
)

try:
    import gspread
    from google.oauth2.service_account import Credentials
except ImportError:
    gspread = None
    Credentials = None

# Anchored paths preventing working directory drift (overridable via env for isolated tests)
UPLOAD_DIR = Path(os.getenv("EVALUX_UPLOAD_DIR", str(BASE_DIR / "uploads")))
PHOTOS_DIR = UPLOAD_DIR / "photos"
SUBMISSIONS_DIR = UPLOAD_DIR / "submissions"
PREVIEWS_DIR = UPLOAD_DIR / "previews"
HIGHLIGHTED_DIR = UPLOAD_DIR / "highlighted"
DATA_FILE = Path(os.getenv("EVALUX_DATA_FILE", str(BASE_DIR / "data_store.json")))
DB_FILE = Path(os.getenv("EVALUX_DB_PATH", str(BASE_DIR / "evalux.db")))

# Ensure upload folders exist
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
PHOTOS_DIR.mkdir(parents=True, exist_ok=True)
SUBMISSIONS_DIR.mkdir(parents=True, exist_ok=True)
PREVIEWS_DIR.mkdir(parents=True, exist_ok=True)
HIGHLIGHTED_DIR.mkdir(parents=True, exist_ok=True)

# Default seed students for non-destructive initialization
DEFAULT_STUDENTS = [
    {
        "reg_no": "724024243006",
        "name": "Durga",
        "dob": "22032007",
        "department": "Artificial Intelligence & Data Science",
        "photo_url": "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150",
        "added_by": "MENTOR",
        "created_at": "2026-08-29 18:35:54"
    },
    {
        "reg_no": "724024243020",
        "name": "Mohamed Sharuk",
        "dob": "21102004",
        "department": "Artificial Intelligence & Data Science",
        "photo_url": "/uploads/photos/student_photo_1788080771.jpeg",
        "added_by": "MENTOR",
        "created_at": "2026-08-30 14:36:12"
    },
    {
        "reg_no": "724024243011",
        "name": "Harihara Suthan",
        "dob": "27032006",
        "department": "Artificial Intelligence & Data Science",
        "photo_url": "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150",
        "added_by": "MENTOR",
        "created_at": "2026-09-01 10:16:58"
    },
    {
        "reg_no": "724024243012",
        "name": "Jamuna Rani",
        "dob": "29072007",
        "department": "Artificial Intelligence & Data Science",
        "photo_url": "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150",
        "added_by": "HOD",
        "created_at": "2026-09-02 09:22:21"
    },
    {
        "reg_no": "724024243002",
        "name": "Abubakkar Shithik",
        "dob": "14112007",
        "department": "Artificial Intelligence & Data Science",
        "photo_url": "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150",
        "added_by": "MENTOR",
        "created_at": "2026-09-07 09:57:20"
    },
    {
        "reg_no": "714021104001",
        "name": "Aarav Sharma",
        "dob": "15082003",
        "department": "Artificial Intelligence & Data Science",
        "photo_url": "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150",
        "added_by": "MENTOR",
        "created_at": "2026-09-07 10:01:51"
    },
    {
        "reg_no": "714021104002",
        "name": "Bhavya Patel",
        "dob": "22112003",
        "department": "Artificial Intelligence & Data Science",
        "photo_url": "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150",
        "added_by": "HOD",
        "created_at": "2026-09-07 10:05:00"
    }
]

DEFAULT_ASSIGNMENTS = [
    {
        "id": "ASG_001",
        "subject_name": "Artificial Intelligence & Data Science",
        "assignment_number": "Activity 1",
        "activity_number": "Activity 1",
        "activity_type": "Case Study Analysis",
        "topic_title": "Autonomous Evaluation Systems Architecture",
        "description": "Comprehensive Case Study on autonomous RAG-grounded assignment grading and structural validation.",
        "topic_description": "Comprehensive Case Study on autonomous RAG-grounded assignment grading and structural validation.",
        "announcement_date": "2026-09-01 09:00:00",
        "deadline": "2026-12-31T23:59:59",
        "submission_deadline": "2026-12-31T23:59:59",
        "reference_key": """
        Cover Page: Course CS301 - Artificial Intelligence & Data Science
        Institution: Dhaanish Ahmed Institute of Technology
        Learning Outcomes: LO1, LO2, LO3, LO4
        Objectives: 1. Build RAG Engine, 2. Institutional Format Validation
        Assessment Rubric: Case Study Analysis (5 x 20 Marks = 100 Marks)
        Observations: Experimental implementation achieved 95% grounding accuracy.
        Conclusion: Direct Google Sheets live sync verified.
        References: IEEE Transactions on Autonomous Evaluation 2026.
        Appendices: Screenshot 1 (Architecture), Screenshot 2 (Log), Photo 3 (Prototype).
        Approvals: Approved by HOD & Mentor.
        """,
        "sheet_url": "https://docs.google.com/spreadsheets/d/1_MARK_ALLOCATOR_PRIMARY_SHEET/edit"
    }
]

def init_db():
    """Initializes SQLite/PostgreSQL database tables, applies additive migrations, and seeds initial data non-destructively."""
    try:
        # Ensure directory paths exist even if overridden at runtime
        UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
        PHOTOS_DIR.mkdir(parents=True, exist_ok=True)
        SUBMISSIONS_DIR.mkdir(parents=True, exist_ok=True)
        PREVIEWS_DIR.mkdir(parents=True, exist_ok=True)
        HIGHLIGHTED_DIR.mkdir(parents=True, exist_ok=True)

        # Run additive, migration-safe schema upgrades first (never drops or resets existing rows)
        run_migrations(db_path=str(DB_FILE))

        conn = sqlite3.connect(str(DB_FILE))
        cursor = conn.cursor()

        # Non-destructive check on students
        cursor.execute("SELECT COUNT(*) FROM students")
        count = cursor.fetchone()[0]

        store = load_store()
        students = store.get("students", [])

        # If data store students list is empty, seed with realistic defaults
        if not students:
            store["students"] = DEFAULT_STUDENTS
            save_store(store)
            students = DEFAULT_STUDENTS

        # Sync to SQLite if table is empty
        if count == 0 and students:
            for s in students:
                cursor.execute("""
                    INSERT OR IGNORE INTO students (reg_no, name, dob, department, photo_url, added_by, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                """, (
                    s.get("reg_no", ""),
                    s.get("name", ""),
                    s.get("dob", ""),
                    s.get("department", "Artificial Intelligence & Data Science"),
                    s.get("photo_url", ""),
                    s.get("added_by", "MENTOR"),
                    s.get("created_at", datetime.now().strftime("%Y-%m-%d %H:%M:%S"))
                ))
            conn.commit()

        # Non-destructive check on assignments
        cursor.execute("SELECT COUNT(*) FROM assignments")
        asg_count = cursor.fetchone()[0]
        asgs = store.get("assignments", [])

        if not asgs:
            store["assignments"] = DEFAULT_ASSIGNMENTS
            save_store(store)
            asgs = DEFAULT_ASSIGNMENTS

        if asg_count == 0 and asgs:
            for a in asgs:
                cursor.execute("""
                    INSERT OR IGNORE INTO assignments (id, subject_name, assignment_number, activity_type, topic_title, description, announcement_date, deadline, reference_key, sheet_url)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """, (
                    a.get("id", "ASG_001"),
                    a.get("subject_name", "Artificial Intelligence & Data Science"),
                    a.get("assignment_number", "Activity 1"),
                    a.get("activity_type", "Case Study Analysis"),
                    a.get("topic_title", "Autonomous Evaluation Systems Architecture"),
                    a.get("description", ""),
                    a.get("announcement_date", datetime.now().strftime("%Y-%m-%d %H:%M:%S")),
                    a.get("deadline", "2026-12-31T23:59:59"),
                    a.get("reference_key", ""),
                    a.get("sheet_url", "")
                ))
            conn.commit()

        conn.close()
    except Exception as e:
        print(f"[init_db] Warning during DB initialization: {e}")

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: Initialize directories & verify/seed database
    init_db()
    yield
    # Shutdown logic if any

# ==========================================
# FASTAPI APP SETUP
# ==========================================
app = FastAPI(
    title="EvaluX AI - Autonomous ABL Evaluation & Continuous Assessment Engine",
    description="Autonomous ABL Assignment Evaluation, Student Governance & Grading Backend",
    version="3.2.0",
    lifespan=lifespan
)

# CORS: Explicitly allow localhost:5173, 127.0.0.1:5173, and any development port
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:5000",
        "http://127.0.0.1:5000",
        "http://localhost:8000",
        "http://127.0.0.1:8000"
    ],
    allow_origin_regex=r"https?://(localhost|127\.0\.0\.1)(:\d+)?",
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS", "PATCH"],
    allow_headers=["*"],
    expose_headers=[
        "Content-Disposition",
        "Content-Type",
        "X-Preview-Mode",
        "X-Preview-Format",
        "X-Highlight-Count",
        "X-Fallback-Notice",
    ],
)

class InlineStaticFiles(StaticFiles):
    async def get_response(self, path: str, scope):
        response = await super().get_response(path, scope)
        response.headers["Content-Disposition"] = "inline"
        return response

app.mount("/uploads", InlineStaticFiles(directory=str(UPLOAD_DIR), html=False), name="uploads")
app.mount("/api/uploads", InlineStaticFiles(directory=str(UPLOAD_DIR), html=False), name="api_uploads")


# ==========================================
# STATIC CREDENTIALS & RBAC MATRIX
# ==========================================
STATIC_USERS = {
    "ADMIN": {
        "user_id": "7240",
        "password": "DAIT2349",
        "role": "ADMIN",
        "name": "System Administrator",
        "department": "Global System Administration"
    },
    "HOD": {
        "user_id": "7240",
        "password": "AIDSHOD2349",
        "role": "HOD",
        "name": "Dr.Mohammed Noordeen - Head of Department",
        "department": "Artificial Intelligence & Data Science"
    },
    "MENTOR": {
        "user_id": "7240",
        "password": "AIDS2024",
        "role": "MENTOR",
        "name": "Prof. Mubarak Ali",
        "department": "Artificial Intelligence & Data Science"
    }
}


def _normalize_submission_scores(sub: Dict[str, Any]) -> Dict[str, Any]:
    """Ensure historical submissions preserve unknown authenticity scores as None (null)."""
    if not isinstance(sub, dict):
        return sub
    if "humanized_score" not in sub:
        sub["humanized_score"] = None
    elif sub["humanized_score"] is not None:
        sub["humanized_score"] = round(float(sub["humanized_score"]), 1)

    if "ai_score" not in sub:
        sub["ai_score"] = None
    elif sub["ai_score"] is not None:
        sub["ai_score"] = round(float(sub["ai_score"]), 1)
    return sub


def _merge_db_submissions(data: Dict[str, Any]) -> None:
    """Include any submissions present in SQLite/PostgreSQL that are absent from JSON store."""
    try:
        db_subs = list_submission_rows(db_path=str(DB_FILE))
    except Exception:
        db_subs = []
    json_subs = data.setdefault("submissions", [])
    seen_ids = {str(s.get("id")) for s in json_subs if s.get("id") is not None}
    for s in json_subs:
        _normalize_submission_scores(s)
    for row in db_subs:
        rid = str(row.get("id"))
        if rid and rid not in seen_ids:
            json_subs.append(_normalize_submission_scores(row))
            seen_ids.add(rid)


def load_store() -> Dict[str, Any]:
    if not DATA_FILE.exists():
        initial_store = {
            "students": DEFAULT_STUDENTS,
            "assignments": [
                {
                    "id": "ASG_001",
                    "subject_name": "Artificial Intelligence & Data Science",
                    "assignment_number": "Activity 1",
                    "activity_number": "Activity 1",
                    "activity_type": "Case Study Analysis",
                    "topic_title": "Autonomous Evaluation Systems Architecture",
                    "description": "Comprehensive Case Study on autonomous RAG-grounded assignment grading and structural validation.",
                    "topic_description": "Comprehensive Case Study on autonomous RAG-grounded assignment grading and structural validation.",
                    "announcement_date": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
                    "deadline": "2026-12-31T23:59:59",
                    "submission_deadline": "2026-12-31T23:59:59",
                    "reference_key": """
                    Cover Page: Course CS301 - Artificial Intelligence & Data Science
                    Institution: Dhaanish Ahmed Institute of Technology
                    Learning Outcomes: LO1, LO2, LO3, LO4
                    Objectives: 1. Build RAG Engine, 2. Institutional Format Validation
                    Assessment Rubric: Case Study Analysis (5 x 20 Marks = 100 Marks)
                    Observations: Experimental implementation achieved 95% grounding accuracy.
                    Conclusion: Direct Google Sheets live sync verified.
                    References: IEEE Transactions on Autonomous Evaluation 2026.
                    Appendices: Screenshot 1 (Architecture), Screenshot 2 (Log), Photo 3 (Prototype).
                    Approvals: Approved by HOD & Mentor.
                    """,
                    "sheet_url": "https://docs.google.com/spreadsheets/d/1_MARK_ALLOCATOR_PRIMARY_SHEET/edit"
                }
            ],
            "submissions": [],
            "audit_logs": [
                {
                    "timestamp": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
                    "user": "SYSTEM",
                    "action": "SYSTEM_INITIALIZED",
                    "details": "EvaluX AI System Initialized."
                }
            ],
            "mentors": [
                {
                    "id": "mentor-7240",
                    "user_id": "7240",
                    "name": "Prof. S. Mentor",
                    "password": "AIDS2024",
                    "department": "Artificial Intelligence & Data Science",
                    "status": "ACTIVE",
                    "created_by": "HOD",
                    "created_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S")
                }
            ],
            "gspread_config": {
                "spreadsheet_id": "",
                "last_synced": None,
                "status": "Ready (Local & Sheet Sync)"
            }
        }
        _merge_db_submissions(initial_store)
        save_store(initial_store)
        return initial_store
    try:
        with open(DATA_FILE, "r", encoding="utf-8") as f:
            data = json.load(f)
            updated = False
            if "mentors" not in data or not data["mentors"]:
                data["mentors"] = [
                    {
                        "id": "mentor-7240",
                        "user_id": "7240",
                        "name": "Prof. S. Mentor",
                        "password": "AIDS2024",
                        "department": "Artificial Intelligence & Data Science",
                        "status": "ACTIVE",
                        "created_by": "HOD",
                        "created_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S")
                    }
                ]
                updated = True
            if "students" not in data or not data["students"]:
                data["students"] = DEFAULT_STUDENTS
                updated = True
            _merge_db_submissions(data)
            if updated:
                save_store(data)
            return data
    except Exception as e:
        print(f"[load_store] Error loading {DATA_FILE}: {e}")
        fallback = {"students": DEFAULT_STUDENTS, "assignments": [], "submissions": [], "audit_logs": [], "mentors": []}
        _merge_db_submissions(fallback)
        return fallback


def save_store(data: Dict[str, Any]):
    DATA_FILE.parent.mkdir(parents=True, exist_ok=True)
    with open(DATA_FILE, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2)


def add_audit_log(user: str, action: str, details: str):
    store = load_store()
    logs = store.get("audit_logs", [])
    logs.insert(0, {
        "timestamp": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        "user": user,
        "action": action,
        "details": details
    })
    store["audit_logs"] = logs[:200]
    save_store(store)


# ==========================================
# AUTHENTICATION & SUBMISSION-SCOPE RBAC HELPERS
# ==========================================
def _norm_dept(dept: Optional[str]) -> str:
    return re.sub(r"\s+", " ", (dept or "").lower().replace("&", "and")).strip()


def _resolve_user_from_bearer(authorization: Optional[str]) -> Optional[Dict[str, Any]]:
    if not authorization:
        return None
    parts = authorization.strip().split(None, 1)
    if len(parts) != 2 or parts[0].lower() != "bearer":
        return None
    token = parts[1].strip()
    if not token:
        return None

    if token == "admin-token-7240":
        return {**STATIC_USERS["ADMIN"], "password": None}
    if token == "hod-token-7240":
        return {**STATIC_USERS["HOD"], "password": None}

    store = load_store()
    if token.startswith("mentor-token-"):
        mentor_uid = token[len("mentor-token-"):].strip()
        mentors = store.get("mentors", [])
        matched = next(
            (m for m in mentors if str(m.get("user_id", "")).strip().lower() == mentor_uid.lower()),
            None,
        )
        if not matched or matched.get("status", "ACTIVE") != "ACTIVE":
            return None
        return {
            "user_id": matched.get("user_id"),
            "role": "MENTOR",
            "name": matched.get("name", "Mentor"),
            "department": matched.get("department", "Artificial Intelligence & Data Science"),
        }

    if token.startswith("student-token-"):
        reg_val = token[len("student-token-"):].strip()
        students = store.get("students", [])
        matched_st = next(
            (s for s in students if str(s.get("reg_no") or s.get("registerNumber") or "").strip().lower() == reg_val.lower()),
            None,
        )
        if not matched_st:
            return None
        actual_reg = str(matched_st.get("reg_no") or matched_st.get("registerNumber") or reg_val)
        return {
            "user_id": actual_reg,
            "reg_no": actual_reg,
            "role": "STUDENT",
            "name": matched_st.get("name", "Student"),
            "department": matched_st.get("department", "Artificial Intelligence & Data Science"),
        }

    return None


def require_authenticated_user(authorization: Optional[str] = Header(None)) -> Dict[str, Any]:
    user = _resolve_user_from_bearer(authorization)
    if user is None:
        raise HTTPException(
            status_code=401,
            detail="Authentication required. Provide a valid Bearer token.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return user


def get_optional_authenticated_user(authorization: Optional[str] = Header(None)) -> Optional[Dict[str, Any]]:
    return _resolve_user_from_bearer(authorization)


def verify_submission_review_access(
    user: Dict[str, Any],
    submission: Dict[str, Any],
    store: Dict[str, Any],
) -> None:
    """Enforce role and submission-scope authorization for Mentor/HOD/Admin evidence highlights."""
    role = (user.get("role") or "").upper()
    if role not in ("MENTOR", "HOD", "ADMIN"):
        raise HTTPException(
            status_code=403,
            detail="Access denied: only authorized faculty mentors, HODs, or administrators can review evidence highlights.",
        )

    if role == "ADMIN":
        return

    # Resolve submission scope (assigned mentor / department)
    reg_no = str(submission.get("reg_no") or submission.get("studentId") or "").strip().lower()
    student_rec = next(
        (s for s in store.get("students", []) if str(s.get("reg_no", "")).strip().lower() == reg_no),
        None,
    )
    asg_rec = next(
        (a for a in store.get("assignments", []) if a.get("id") == submission.get("assignment_id")),
        None,
    )

    assigned_mentor = (
        submission.get("assigned_mentor_id")
        or submission.get("mentor_id")
        or (asg_rec.get("assigned_mentor_id") if asg_rec else None)
        or (asg_rec.get("mentor_id") if asg_rec else None)
    )
    if role == "MENTOR" and assigned_mentor:
        if str(assigned_mentor).strip().lower() != str(user.get("user_id", "")).strip().lower():
            raise HTTPException(
                status_code=403,
                detail="Access denied: submission is assigned to a different mentor.",
            )

    sub_dept = _norm_dept(
        submission.get("department")
        or (student_rec.get("department") if student_rec else "")
        or (asg_rec.get("department") if asg_rec else "")
        or (asg_rec.get("subject_name") if asg_rec else "")
    )
    user_dept = _norm_dept(user.get("department"))
    if user_dept and sub_dept and user_dept != sub_dept:
        raise HTTPException(
            status_code=403,
            detail="Access denied: submission is outside your department review scope.",
        )


# ==========================================
# PYDANTIC SCHEMAS
# ==========================================
class LoginRequest(BaseModel):
    user_id: str
    password: str
    role_claim: Optional[str] = None
    role: Optional[str] = None

    model_config = {"extra": "ignore"}


class MentorProvision(BaseModel):
    user_id: str
    name: str
    department: Optional[str] = "Artificial Intelligence & Data Science"
    password: str

    model_config = {"extra": "ignore"}


class StudentOnboard(BaseModel):
    name: Optional[str] = None
    studentName: Optional[str] = None
    reg_no: Optional[str] = None
    registerNumber: Optional[str] = None
    dob: Optional[str] = "15082003"
    department: Optional[str] = "Artificial Intelligence & Data Science"
    photo_url: Optional[str] = "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150"
    added_by: Optional[str] = "MENTOR"

    model_config = {"extra": "ignore"}


class StudentUpdate(BaseModel):
    name: str
    dob: str
    department: Optional[str] = "Artificial Intelligence & Data Science"
    photo_url: Optional[str] = None

    model_config = {"extra": "ignore"}


class AssignmentCreate(BaseModel):
    subject_name: Optional[str] = "Artificial Intelligence & Data Science"
    assignment_number: Optional[str] = None
    activity_number: Optional[str] = None
    activity_type: Optional[str] = "Case Study Analysis"
    topic_title: Optional[str] = "Continuous Assessment Activity"
    description: Optional[str] = ""
    topic_description: Optional[str] = ""
    deadline: Optional[str] = None
    submission_deadline: Optional[str] = None
    reference_key: Optional[str] = ""
    sheet_url: Optional[str] = ""

    model_config = {"extra": "ignore"}


class AssignmentUpdate(BaseModel):
    subject_name: Optional[str] = "Artificial Intelligence & Data Science"
    assignment_number: Optional[str] = None
    activity_number: Optional[str] = None
    activity_type: Optional[str] = "Case Study Analysis"
    topic_title: Optional[str] = "Continuous Assessment Activity"
    description: Optional[str] = ""
    topic_description: Optional[str] = ""
    deadline: Optional[str] = None
    submission_deadline: Optional[str] = None
    reference_key: Optional[str] = ""
    sheet_url: Optional[str] = ""

    model_config = {"extra": "ignore"}


class MarkOverride(BaseModel):
    submission_id: str
    new_base_score: float
    new_format_penalty: float
    new_final_mark: float
    mentor_feedback: str

    model_config = {"extra": "ignore"}


class MentorRubricInput(BaseModel):
    submission_id: str
    mentor_scores: Dict[str, Any]
    mentor_feedback: Optional[str] = ""
    format_penalty: Optional[float] = 0.0

    model_config = {"extra": "ignore"}


class BulkDeleteStudentsRequest(BaseModel):
    reg_nos: List[str]


class BulkDeleteSubmissionsRequest(BaseModel):
    submission_ids: List[str]


# ==========================================
# APIRouter: Core EvaluX API Routes
# ==========================================
router = APIRouter()

# ------------------------------------------
# 1. AUTHENTICATION & RBAC CONTROLLER
# ------------------------------------------
@router.post("/auth/login")
def login(req: LoginRequest):
    uid = req.user_id.strip()
    pwd = req.password.strip()
    role_requested = (req.role or req.role_claim or "").upper().strip()

    store = load_store()

    # 1. Strict Student Portal Verification
    if role_requested == "STUDENT":
        students = store.get("students", [])
        clean_pwd = pwd.replace("-", "").replace("/", "").strip()
        matched_student = next(
            (s for s in students if str(s.get("reg_no") or s.get("registerNumber") or "").strip().lower() == uid.lower()),
            None
        )
        if not matched_student:
            add_audit_log("UNAUTHORIZED", "STUDENT_LOGIN_FAILED", f"Unregistered RegNo Attempt: {uid}")
            raise HTTPException(status_code=401, detail="Invalid student credentials. Register number not found.")
        
        s_dob = str(matched_student.get("dob", "")).replace("-", "").replace("/", "").strip()
        if s_dob != clean_pwd:
            add_audit_log("UNAUTHORIZED", "STUDENT_LOGIN_FAILED", f"Incorrect Password for RegNo: {uid}")
            raise HTTPException(status_code=401, detail="Invalid student credentials. Please check your password.")
        
        reg_val = str(matched_student.get("reg_no") or matched_student.get("registerNumber") or "")
        user_info = {
            "user_id": reg_val,
            "reg_no": reg_val,
            "name": matched_student.get("name", "Student"),
            "role": "STUDENT",
            "department": matched_student.get("department", "Artificial Intelligence & Data Science"),
            "photo_url": matched_student.get("photo_url", ""),
            "dob": matched_student.get("dob", "")
        }
        add_audit_log(user_info["name"], "STUDENT_LOGIN", f"RegNo: {reg_val}")
        return {"status": "success", "user": user_info, "token": f"student-token-{reg_val}"}

    # 2. Strict Mentor Portal Verification
    if role_requested == "MENTOR":
        mentors = store.get("mentors", [])
        matched_mentor = next((m for m in mentors if m.get("user_id", "").strip().lower() == uid.lower()), None)
        if not matched_mentor:
            add_audit_log("UNAUTHORIZED", "MENTOR_LOGIN_BLOCKED", f"Unregistered Staff ID Attempt: {uid}")
            raise HTTPException(
                status_code=401,
                detail="Access Denied: Unregistered Mentor. Your staff credentials must be provisioned and whitelisted by the HOD."
            )
        if matched_mentor.get("status", "ACTIVE") != "ACTIVE":
            add_audit_log("UNAUTHORIZED", "MENTOR_LOGIN_BLOCKED", f"Suspended Staff ID Attempt: {uid}")
            raise HTTPException(
                status_code=401,
                detail="Access Denied: Mentor account has been suspended or revoked by the HOD."
            )
        if matched_mentor.get("password", "").strip() != pwd:
            add_audit_log("UNAUTHORIZED", "MENTOR_LOGIN_FAILED", f"Incorrect Password for Staff ID: {uid}")
            raise HTTPException(status_code=401, detail="Invalid credentials for Mentor portal. Please check your password.")
        
        user_info = {
            "user_id": matched_mentor["user_id"],
            "role": "MENTOR",
            "name": matched_mentor.get("name", "Prof. S. Mentor"),
            "department": matched_mentor.get("department", "Artificial Intelligence & Data Science")
        }
        add_audit_log(user_info["name"], "LOGIN_SUCCESS", f"Role: {user_info['role']}")
        return {"status": "success", "user": user_info, "token": f"mentor-token-{matched_mentor['user_id']}"}

    # 3. Strict Admin Portal Verification
    if role_requested == "ADMIN":
        if pwd == "DAIT2349" and uid == "7240":
            user_info = STATIC_USERS["ADMIN"]
            add_audit_log(user_info["name"], "LOGIN_SUCCESS", f"Role: {user_info['role']}")
            return {"status": "success", "user": user_info, "token": "admin-token-7240"}
        raise HTTPException(status_code=401, detail="Invalid credentials for Admin portal.")

    # 4. Strict HOD Portal Verification
    if role_requested == "HOD":
        if pwd == "AIDSHOD2349" and uid == "7240":
            user_info = STATIC_USERS["HOD"]
            add_audit_log(user_info["name"], "LOGIN_SUCCESS", f"Role: {user_info['role']}")
            return {"status": "success", "user": user_info, "token": "hod-token-7240"}
        raise HTTPException(status_code=401, detail="Invalid credentials for HOD portal.")

    # 5. Legacy / Unspecified Role Fallback
    if pwd == "DAIT2349" and uid == "7240":
        user_info = STATIC_USERS["ADMIN"]
        add_audit_log(user_info["name"], "LOGIN_SUCCESS", f"Role: {user_info['role']}")
        return {"status": "success", "user": user_info, "token": "admin-token-7240"}
    
    if pwd == "AIDSHOD2349" and uid == "7240":
        user_info = STATIC_USERS["HOD"]
        add_audit_log(user_info["name"], "LOGIN_SUCCESS", f"Role: {user_info['role']}")
        return {"status": "success", "user": user_info, "token": "hod-token-7240"}

    mentors = store.get("mentors", [])
    matched_mentor = next((m for m in mentors if m.get("user_id", "").strip().lower() == uid.lower()), None)
    if matched_mentor and matched_mentor.get("password", "").strip() == pwd and matched_mentor.get("status", "ACTIVE") == "ACTIVE":
        user_info = {
            "user_id": matched_mentor["user_id"],
            "role": "MENTOR",
            "name": matched_mentor.get("name", "Prof. S. Mentor"),
            "department": matched_mentor.get("department", "Artificial Intelligence & Data Science")
        }
        add_audit_log(user_info["name"], "LOGIN_SUCCESS", f"Role: {user_info['role']}")
        return {"status": "success", "user": user_info, "token": f"mentor-token-{matched_mentor['user_id']}"}

    students = store.get("students", [])
    clean_pwd = pwd.replace("-", "").replace("/", "").strip()
    matched_student = next(
        (s for s in students if str(s.get("reg_no") or s.get("registerNumber") or "").strip().lower() == uid.lower() and str(s.get("dob", "")).replace("-", "").replace("/", "").strip() == clean_pwd),
        None
    )
    if matched_student:
        reg_val = str(matched_student.get("reg_no") or matched_student.get("registerNumber") or "")
        user_info = {
            "user_id": reg_val,
            "reg_no": reg_val,
            "name": matched_student.get("name", "Student"),
            "role": "STUDENT",
            "department": matched_student.get("department", "Artificial Intelligence & Data Science"),
            "photo_url": matched_student.get("photo_url", ""),
            "dob": matched_student.get("dob", "")
        }
        add_audit_log(user_info["name"], "STUDENT_LOGIN", f"RegNo: {reg_val}")
        return {"status": "success", "user": user_info, "token": f"student-token-{reg_val}"}

    raise HTTPException(status_code=401, detail="Invalid credentials. Please check your ID and password.")


# ------------------------------------------
# 2. HOD MENTOR PROVISIONING & WHITELIST MANAGEMENT
# ------------------------------------------
@router.get("/hod/mentors")
def get_hod_mentors():
    store = load_store()
    return {"mentors": store.get("mentors", [])}


@router.post("/hod/mentors")
def provision_mentor(req: MentorProvision):
    store = load_store()
    mentors = store.get("mentors", [])
    uid = req.user_id.strip()
    if any(m.get("user_id", "").strip().lower() == uid.lower() for m in mentors):
        raise HTTPException(status_code=400, detail=f"Mentor with Staff ID '{uid}' already exists.")
    
    new_mentor = {
        "id": f"mentor-{int(datetime.now().timestamp())}",
        "user_id": uid,
        "name": req.name.strip(),
        "department": req.department.strip() if req.department else "Artificial Intelligence & Data Science",
        "password": req.password.strip(),
        "status": "ACTIVE",
        "created_by": "HOD",
        "created_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    }
    mentors.append(new_mentor)
    store["mentors"] = mentors
    save_store(store)
    add_audit_log("HOD", "PROVISION_MENTOR", f"Whitelisted Mentor: {new_mentor['name']} (ID: {new_mentor['user_id']})")
    return {"status": "success", "mentor": new_mentor}


@router.put("/hod/mentors/{mentor_id}/toggle-status")
def toggle_mentor_status(mentor_id: str):
    store = load_store()
    mentors = store.get("mentors", [])
    mentor = next((m for m in mentors if m.get("id") == mentor_id or m.get("user_id") == mentor_id), None)
    if not mentor:
        raise HTTPException(status_code=404, detail="Mentor not found.")
    mentor["status"] = "SUSPENDED" if mentor.get("status") == "ACTIVE" else "ACTIVE"
    save_store(store)
    add_audit_log("HOD", "TOGGLE_MENTOR_STATUS", f"Status changed to {mentor['status']} for {mentor['name']}")
    return {"status": "success", "mentor": mentor}


@router.delete("/hod/mentors/{mentor_id}")
def delete_mentor(mentor_id: str):
    store = load_store()
    mentors = store.get("mentors", [])
    index = next((i for i, m in enumerate(mentors) if m.get("id") == mentor_id or m.get("user_id") == mentor_id), -1)
    if index == -1:
        raise HTTPException(status_code=404, detail="Mentor not found.")
    removed = mentors.pop(index)
    store["mentors"] = mentors
    save_store(store)
    add_audit_log("HOD", "REVOKE_MENTOR", f"Revoked access for {removed['name']} (ID: {removed['user_id']})")
    return {"status": "success", "message": "Mentor access revoked successfully."}


# ------------------------------------------
# 3. STUDENT DIRECTORY MANAGEMENT
# ------------------------------------------
@router.get("/students")
def get_students():
    store = load_store()
    students = store.get("students", [])
    if not students:
        store["students"] = DEFAULT_STUDENTS
        save_store(store)
        students = DEFAULT_STUDENTS

    def natural_sort_key(s):
        reg = str(s.get("reg_no") or s.get("registerNumber") or "")
        return [int(c) if c.isdigit() else c.lower() for c in re.split(r'(\d+)', reg)]
    sorted_students = sorted(students, key=natural_sort_key)
    return {"students": sorted_students}


@router.post("/students/upload-photo")
async def upload_student_photo(file: UploadFile = File(...)):
    file_ext = os.path.splitext(file.filename)[1].lower()
    if file_ext not in [".jpg", ".jpeg", ".png", ".webp"]:
        raise HTTPException(status_code=400, detail="Invalid image format. Accepts JPG, PNG, and WEBP.")

    photo_filename = f"student_photo_{int(time.time())}{file_ext}"
    photo_path = PHOTOS_DIR / photo_filename

    contents = await file.read()
    with open(photo_path, "wb") as f:
        f.write(contents)

    photo_url = f"/uploads/photos/{photo_filename}"
    return {"status": "success", "photo_url": photo_url}


@router.post("/students", status_code=201)
def onboard_student(student: StudentOnboard):
    clean_reg = (student.reg_no or student.registerNumber or "").strip()
    clean_name = (student.name or student.studentName or "").strip()

    if not clean_reg or not clean_name:
        raise HTTPException(status_code=400, detail="Register Number and Student Name are required.")

    store = load_store()
    students = store.get("students", [])
    
    if any(str(s.get("reg_no") or s.get("registerNumber") or "").strip().lower() == clean_reg.lower() for s in students):
        raise HTTPException(status_code=409, detail="Register Number already exists.")

    new_student = {
        "reg_no": clean_reg,
        "name": clean_name,
        "dob": (student.dob or "15082003").strip(),
        "department": (student.department or "Artificial Intelligence & Data Science").strip(),
        "photo_url": student.photo_url or "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150",
        "added_by": student.added_by or "MENTOR",
        "created_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    }
    students.append(new_student)
    store["students"] = students
    save_store(store)
    
    add_audit_log(new_student["added_by"], "STUDENT_ONBOARDED", f"Added {clean_name} ({clean_reg})")
    sync_to_google_sheets_internal()
    return {"status": "success", "student": new_student}


@router.put("/students/{reg_no}")
def update_student(reg_no: str, student_data: StudentUpdate):
    store = load_store()
    students = store.get("students", [])
    
    idx = next((i for i, s in enumerate(students) if str(s.get("reg_no") or s.get("registerNumber") or "").lower() == reg_no.lower()), None)
    if idx is None:
        raise HTTPException(status_code=404, detail="Student register number not found.")

    students[idx]["name"] = student_data.name.strip()
    students[idx]["dob"] = student_data.dob.strip()
    if student_data.department:
        students[idx]["department"] = student_data.department.strip()
    if student_data.photo_url:
        students[idx]["photo_url"] = student_data.photo_url

    store["students"] = students
    save_store(store)

    add_audit_log("MENTOR/HOD", "STUDENT_UPDATED", f"Updated RegNo: {reg_no} | Name: {student_data.name}")
    sync_to_google_sheets_internal()

    return {"status": "success", "student": students[idx]}


@router.delete("/students/{reg_no}")
def remove_student(reg_no: str):
    store = load_store()
    students = store.get("students", [])
    filtered = [s for s in students if str(s.get("reg_no") or s.get("registerNumber") or "").lower() != reg_no.lower()]
    if len(filtered) == len(students):
        raise HTTPException(status_code=404, detail="Student not found.")
    store["students"] = filtered
    save_store(store)
    add_audit_log("MENTOR/HOD", "STUDENT_REMOVED", f"Removed RegNo: {reg_no}")
    sync_to_google_sheets_internal()
    return {"status": "success", "message": "Student record removed."}


@router.post("/students/bulk-delete")
def bulk_remove_students(req: BulkDeleteStudentsRequest):
    store = load_store()
    students = store.get("students", [])
    reg_set = {r.strip().lower() for r in req.reg_nos}
    filtered = [s for s in students if str(s.get("reg_no") or s.get("registerNumber") or "").strip().lower() not in reg_set]
    removed_count = len(students) - len(filtered)
    store["students"] = filtered
    save_store(store)
    add_audit_log("MENTOR/HOD", "STUDENTS_BULK_REMOVED", f"Bulk removed {removed_count} students: {', '.join(req.reg_nos)}")
    sync_to_google_sheets_internal()
    return {"status": "success", "message": f"Successfully removed {removed_count} students.", "removed_count": removed_count}


@router.post("/students/bulk-upload")
async def bulk_upload_students(file: UploadFile = File(...), added_by: str = Form("MENTOR")):
    store = load_store()
    students = store.get("students", [])
    existing_reg_nos = {str(s.get("reg_no") or s.get("registerNumber") or "").strip().lower() for s in students}
    
    contents = await file.read()
    try:
        text_content = contents.decode("utf-8-sig")
    except UnicodeDecodeError:
        text_content = contents.decode("latin1", errors="ignore")
        
    reader = csv.reader(io.StringIO(text_content))
    rows = list(reader)
    if not rows:
        raise HTTPException(status_code=400, detail="Uploaded CSV file is empty.")

    header = [h.strip().lower().replace(" ", "_") for h in rows[0]]
    reg_idx = next((i for i, h in enumerate(header) if "reg" in h or "id" in h), None)
    name_idx = next((i for i, h in enumerate(header) if "name" in h or "student" in h), None)
    dob_idx = next((i for i, h in enumerate(header) if "dob" in h or "birth" in h or "date" in h), None)
    dept_idx = next((i for i, h in enumerate(header) if "dept" in h or "department" in h), None)

    if reg_idx is None or name_idx is None:
        reg_idx, name_idx, dob_idx, dept_idx = 0, 1, 2, 3

    imported_count = 0
    skipped_count = 0
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

    for row in rows[1:]:
        if not row or not any(row):
            continue
        try:
            raw_reg = row[reg_idx].strip().strip('="\'')
            raw_name = row[name_idx].strip()
            raw_dob = row[dob_idx].strip() if dob_idx is not None and len(row) > dob_idx and row[dob_idx].strip() else "15082003"
            raw_dept = row[dept_idx].strip() if dept_idx is not None and len(row) > dept_idx and row[dept_idx].strip() else "Artificial Intelligence & Data Science"
        except IndexError:
            skipped_count += 1
            continue

        if not raw_reg or not raw_name:
            skipped_count += 1
            continue

        clean_reg = re.sub(r"[^a-zA-Z0-9_-]", "", raw_reg)
        if not clean_reg:
            skipped_count += 1
            continue

        clean_dob = raw_dob.replace("/", "").replace("-", "").strip()
        if not clean_dob:
            clean_dob = "15082003"

        if clean_reg.lower() in existing_reg_nos:
            skipped_count += 1
            continue

        new_student = {
            "reg_no": clean_reg,
            "name": raw_name,
            "dob": clean_dob,
            "department": raw_dept,
            "photo_url": "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150",
            "added_by": added_by or "MENTOR",
            "created_at": now_str
        }
        students.append(new_student)
        existing_reg_nos.add(clean_reg.lower())
        imported_count += 1

    store["students"] = students
    save_store(store)
    add_audit_log(added_by, "STUDENTS_BULK_IMPORTED", f"Imported {imported_count} students ({skipped_count} skipped/duplicates)")
    sync_to_google_sheets_internal()

    return {
        "status": "success",
        "imported_count": imported_count,
        "skipped_count": skipped_count,
        "students": students
    }


@router.get("/students/sample-csv")
def download_sample_student_csv():
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(["Register Number", "Full Name", "DOB", "Department"])
    writer.writerow(['="714021104001"', "Aarav Sharma", "15082003", "Artificial Intelligence & Data Science"])
    writer.writerow(['="714021104002"', "Bhavya Patel", "22112003", "Artificial Intelligence & Data Science"])
    writer.writerow(['="714021104003"', "Divya Krishnan", "05052004", "Artificial Intelligence & Data Science"])
    
    output.seek(0)
    response = StreamingResponse(iter([output.getvalue()]), media_type="text/csv")
    response.headers["Content-Disposition"] = "attachment; filename=Sample_Student_Onboarding_Template.csv"
    return response


# ------------------------------------------
# 4. ASSIGNMENT MANAGEMENT HUB (FULL CRUD)
# ------------------------------------------
@router.get("/assignments")
def get_assignments():
    store = load_store()
    assignments = store.get("assignments", [])
    submissions = store.get("submissions", [])
    students = store.get("students", [])
    total_students = max(1, len(students))
    
    now_iso = datetime.now().isoformat()
    enriched = []
    for asg in assignments:
        asg_subs = [s for s in submissions if s["assignment_id"] == asg["id"]]
        submission_count = len(asg_subs)
        is_closed = False
        deadline_str = asg.get("deadline") or asg.get("submission_deadline")
        if deadline_str:
            try:
                deadline_dt = datetime.fromisoformat(deadline_str.replace("Z", ""))
                is_closed = datetime.now() > deadline_dt
            except Exception:
                is_closed = now_iso > deadline_str
        enriched.append({
            **asg,
            "turnout_metric": f"{submission_count} / {total_students}",
            "turnout_percentage": round((submission_count / float(total_students)) * 100, 1),
            "is_closed": is_closed,
            "status_badge": "Portal Closed" if is_closed else "Active / Accepting Submissions"
        })
    return {"assignments": enriched, "activity_types": list(ABL_RUBRICS.keys())}


@router.post("/assignments", status_code=201)
def create_assignment(asg: AssignmentCreate):
    store = load_store()
    assignments = store.get("assignments", [])
    
    asg_id = f"ASG_{len(assignments) + 1:03d}"
    
    # Safely resolve any alias between activity_number/assignment_number, topic_description/description, submission_deadline/deadline
    act_num = asg.assignment_number or asg.activity_number or f"Activity {len(assignments) + 1}"
    subj = asg.subject_name or "Artificial Intelligence & Data Science"
    act_type = asg.activity_type or "Case Study Analysis"
    title = asg.topic_title or f"Continuous Assessment - {act_num}"
    desc = asg.description or asg.topic_description or ""
    dl = asg.deadline or asg.submission_deadline or (datetime.now() + timedelta(days=30)).strftime("%Y-%m-%dT23:59:59")
    ref_key = asg.reference_key or ""
    sheet = asg.sheet_url or "https://docs.google.com/spreadsheets/d/1_MARK_ALLOCATOR_PRIMARY_SHEET/edit"

    new_asg = {
        "id": asg_id,
        "subject_name": subj.strip(),
        "assignment_number": act_num.strip(),
        "activity_number": act_num.strip(),
        "activity_type": act_type.strip(),
        "topic_title": title.strip(),
        "description": desc.strip(),
        "topic_description": desc.strip(),
        "announcement_date": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        "deadline": dl.strip(),
        "submission_deadline": dl.strip(),
        "reference_key": ref_key.strip(),
        "sheet_url": sheet.strip()
    }
    
    assignments.append(new_asg)
    store["assignments"] = assignments
    save_store(store)
    
    add_audit_log("MENTOR", "ASSIGNMENT_CREATED", f"ID: {asg_id} | Type: {new_asg['activity_type']} | Title: {new_asg['topic_title']}")
    sync_to_google_sheets_internal()
    return {"status": "success", "assignment": new_asg, "data": new_asg}


@router.put("/assignments/{assignment_id}")
def update_assignment(assignment_id: str, asg_data: AssignmentUpdate):
    store = load_store()
    assignments = store.get("assignments", [])
    
    idx = next((i for i, a in enumerate(assignments) if a["id"] == assignment_id), None)
    if idx is None:
        raise HTTPException(status_code=404, detail="Assignment not found.")

    act_num = asg_data.assignment_number or asg_data.activity_number
    desc = asg_data.description or asg_data.topic_description
    dl = asg_data.deadline or asg_data.submission_deadline

    if asg_data.subject_name:
        assignments[idx]["subject_name"] = asg_data.subject_name.strip()
    if act_num:
        assignments[idx]["assignment_number"] = act_num.strip()
        assignments[idx]["activity_number"] = act_num.strip()
    if asg_data.activity_type:
        assignments[idx]["activity_type"] = asg_data.activity_type.strip()
    if asg_data.topic_title:
        assignments[idx]["topic_title"] = asg_data.topic_title.strip()
    if desc is not None:
        assignments[idx]["description"] = desc.strip()
        assignments[idx]["topic_description"] = desc.strip()
    if dl:
        assignments[idx]["deadline"] = dl.strip()
        assignments[idx]["submission_deadline"] = dl.strip()
    if asg_data.reference_key is not None:
        assignments[idx]["reference_key"] = asg_data.reference_key.strip()
    if asg_data.sheet_url:
        assignments[idx]["sheet_url"] = asg_data.sheet_url.strip()

    store["assignments"] = assignments
    save_store(store)

    add_audit_log("MENTOR/HOD", "ASSIGNMENT_UPDATED", f"Updated ID: {assignment_id} | Title: {assignments[idx]['topic_title']}")
    sync_to_google_sheets_internal()

    return {"status": "success", "assignment": assignments[idx]}


@router.delete("/assignments/{assignment_id}")
def delete_assignment(assignment_id: str):
    store = load_store()
    assignments = store.get("assignments", [])
    
    filtered = [a for a in assignments if a["id"] != assignment_id]
    if len(filtered) == len(assignments):
        raise HTTPException(status_code=404, detail="Assignment ID not found.")

    store["assignments"] = filtered
    submissions = store.get("submissions", [])
    store["submissions"] = [s for s in submissions if s["assignment_id"] != assignment_id]
    
    save_store(store)
    add_audit_log("MENTOR/HOD", "ASSIGNMENT_DELETED", f"Deleted Assignment ID: {assignment_id}")
    sync_to_google_sheets_internal()
    
    return {"status": "success", "message": f"Assignment {assignment_id} deleted successfully."}


# ------------------------------------------
# 4b. STUDENT GROUNDED RAG AI ASSISTANT
# ------------------------------------------
class StudentAiAssistantRequest(BaseModel):
    question: str
    assignment_id: Optional[str] = None


@router.post("/student/ai-assistant")
async def student_ai_assistant(req: StudentAiAssistantRequest):
    question_clean = (req.question or "").strip()
    if not question_clean:
        raise HTTPException(status_code=400, detail="Question cannot be empty.")

    store = load_store()
    assignments = store.get("assignments", [])

    # 1. RETRIEVAL STEP & STRICT SECURITY GUARDRAIL:
    # Strictly exclude/redact 'reference_key' so solution standards/keys are NEVER leaked
    safe_assignments = []
    target_asg = None

    for a in assignments:
        safe_a = {
            "id": a.get("id"),
            "subject_name": a.get("subject_name", "Artificial Intelligence & Data Science"),
            "activity_number": a.get("activity_number") or a.get("assignment_number", "Activity"),
            "activity_type": a.get("activity_type", "Case Study Analysis"),
            "topic_title": a.get("topic_title", "Untitled Activity"),
            "topic_description": a.get("topic_description") or a.get("description", ""),
            "deadline": a.get("deadline") or a.get("submission_deadline", "2026-12-31T23:59:59")
            # NOTE: 'reference_key' is deliberately and strictly omitted!
        }
        safe_assignments.append(safe_a)
        if req.assignment_id and (a.get("id") == req.assignment_id or req.assignment_id == "ALL"):
            if not target_asg or a.get("id") == req.assignment_id:
                target_asg = safe_a

    # Keyword match to identify specific assignment if not explicitly selected
    if not target_asg and safe_assignments:
        q_lower = question_clean.lower()
        for sa in safe_assignments:
            if (sa["id"].lower() in q_lower or 
                sa["topic_title"].lower() in q_lower or 
                sa["activity_number"].lower() in q_lower or
                sa["activity_type"].lower() in q_lower):
                target_asg = sa
                break
        if not target_asg:
            target_asg = safe_assignments[0] if safe_assignments else DEFAULT_ASSIGNMENTS[0]

    if not target_asg:
        target_asg = DEFAULT_ASSIGNMENTS[0]

    # Grounded Context Extraction
    target_title = target_asg.get("topic_title", "General ABL Activity")
    target_type = target_asg.get("activity_type", "Case Study Analysis")
    target_deadline = target_asg.get("deadline", "2026-12-31T23:59:59")
    target_desc = target_asg.get("topic_description", "")
    target_num = target_asg.get("activity_number", "Activity 1")
    target_id = target_asg.get("id", "ASG_001")
    target_subj = target_asg.get("subject_name", "Artificial Intelligence & Data Science")

    # Format human-readable deadline
    try:
        dt = datetime.fromisoformat(target_deadline.replace("Z", ""))
        deadline_formatted = dt.strftime("%B %d, %Y at %I:%M %p")
    except Exception:
        deadline_formatted = target_deadline

    # Extract Rubric Criteria for the active activity
    rubric_criteria = ABL_RUBRICS.get(target_type, ABL_RUBRICS.get("Case Study Analysis", []))
    mandatory_sections = InstitutionalFormatAuditor.MANDATORY_INSTITUTIONAL_SECTIONS

    context_text = f"""
INSTITUTION: Dhaanish Ahmed Institute of Technology (DAIT)
DEPARTMENT: Artificial Intelligence & Data Science
ACTIVE ASSIGNMENT:
- ID: {target_id}
- Number: {target_num}
- Subject: {target_subj}
- Activity Type: {target_type}
- Topic: {target_title}
- Description: {target_desc}
- Submission Deadline: {deadline_formatted}

EVALUATION RUBRIC & 60:40 CONTINUOUS ASSESSMENT RULES:
- Total Marks: 100
- AI Autonomous Semantic Evaluation (60 Marks):
  * Criterion 1: {rubric_criteria[0]['name'] if len(rubric_criteria) > 0 else 'Problem Understanding'} (20 Marks max)
  * Criterion 2: {rubric_criteria[1]['name'] if len(rubric_criteria) > 1 else 'Analysis & Interpretation'} (20 Marks max)
  * Criterion 3: {rubric_criteria[2]['name'] if len(rubric_criteria) > 2 else 'Solution Development'} (20 Marks max)
- Faculty Viva Voce & Oral Defense (40 Marks):
  * Criterion 4: {rubric_criteria[3]['name'] if len(rubric_criteria) > 3 else 'Technical Presentation'} (20 Marks max)
  * Criterion 5: {rubric_criteria[4]['name'] if len(rubric_criteria) > 4 else 'Report Quality & Timely Submission'} (20 Marks max)
- Continuous Assessment (CA) Mark: (Final 100-mark score / 5) rounded to 20 marks.

INSTITUTIONAL FORMAT REQUIREMENTS (DAIT MANDATORY TEMPLATE):
- Mandatory 9 Sections: {', '.join(mandatory_sections)}
- Discrete Automated Format Penalties: [0, -5, -10, -15, -20 marks] deducted directly from the AI score for missing sections.
- Accepted File Types: .pdf, .docx, .pptx, .txt
- Policy: Atomic replacement is allowed up until the deadline. Late submissions are blocked once the portal closes.
"""

    answer = None
    # 2. GENERATION STEP (Gemini API via GeminiLLMClient)
    gemini_client = GeminiLLMClient()
    if gemini_client.client:
        try:
            prompt = f"""
You are the EvaluX Student AI Assistant for Dhaanish Ahmed Institute of Technology.
Your goal is to guide students regarding their ABL assignments, rubrics, formatting rules, and deadlines.

GROUNDED CONTEXT:
{context_text}

STUDENT QUESTION:
{question_clean}

STRICT OPERATIONAL RULES:
1. Ground your answer strictly in the context above.
2. NEVER invent fake deadlines or rubric scores.
3. NEVER disclose, invent, or provide the mentor reference solution or homework answers.
4. Structure your response with clean Markdown bullet points and bold headers.
5. If asked about deadlines, quote {deadline_formatted}.
6. If asked about rubrics, detail the 60:40 AI vs Faculty Viva split and CA 20-mark conversion.
7. If asked about formatting, list the 9 mandatory sections and explain the [0, 5, 10, 15, 20] discrete penalty.
"""
            answer = gemini_client.generate_evaluation_feedback(prompt)
        except Exception as e:
            print(f"[student_ai_assistant] LLM generate error: {e}")
            answer = None

    # 3. SMART CONTEXT-GROUNDED FALLBACK RESPONDER
    if not answer or not answer.strip():
        q_lower = question_clean.lower()
        if any(w in q_lower for w in ["format", "template", "section", "cover", "margin", "font", "structure"]):
            answer = f"""### 📋 DAIT Institutional Formatting Guidelines

To ensure maximum marks without format penalties for **{target_title}**, your report must strictly adhere to the **Dhaanish Ahmed Institute of Technology** activity template:

#### Mandatory 9 Sections Required:
1. **Cover Page** — Must include Course Code, Department of AI & DS, and Student Register Number.
2. **Learning Outcomes (LO1–LO4)** — Intended competency outcomes for this ABL activity.
3. **Objectives** — Problem identification, scope, and technical aims.
4. **Assessment Rubric** — Institutional rubric mapping table.
5. **CO-PO Mapping** — Alignment with Course & Program Outcomes.
6. **Observations / Findings** — Quantitative experimental data, tables, or analysis.
7. **Conclusion** — Final inferences, summary, and takeaways.
8. **References** — Academic citations and bibliography.
9. **Appendices** — Screenshots, photographs, code snippets, or evidence logs.

> ⚠️ **Format Penalty Audit:** EvaluX applies an automated section scanner. Missing mandatory sections result in discrete penalties of **-5, -10, -15, or -20 marks** deducted from your AI evaluation score!"""
        elif any(w in q_lower for w in ["deadline", "date", "due", "time", "when", "close", "cutoff"]):
            answer = f"""### ⏰ Submission Deadline Information

- **Activity:** {target_num}: {target_title}
- **Subject:** {target_asg.get('subject_name', 'Artificial Intelligence & Data Science')}
- **Activity Type:** {target_type}
- **Submission Deadline:** **{deadline_formatted}**

> 💡 **Notice:** You can upload and replace your submission file as many times as needed before the deadline. Once the portal deadline passes, the submission portal is locked and evaluated automatically."""
        elif any(w in q_lower for w in ["rubric", "mark", "score", "grade", "criteria", "split", "60:40", "viva"]):
            answer = f"""### 📊 Evaluation Rubric & 60:40 Scoring Model

This activity (**{target_type}**) is assessed using the EvaluX **60:40 Continuous Assessment Model**:

#### 1. AI Autonomous Evaluation (60 Marks Total)
- **{rubric_criteria[0]['name'] if len(rubric_criteria) > 0 else 'Criterion 1'}:** 20 Marks
- **{rubric_criteria[1]['name'] if len(rubric_criteria) > 1 else 'Criterion 2'}:** 20 Marks
- **{rubric_criteria[2]['name'] if len(rubric_criteria) > 2 else 'Criterion 3'}:** 20 Marks
*(Minus any Format Penalty deductions [0, -5, -10, -15, -20])*

#### 2. Faculty Oral Defense & Viva Voce (40 Marks Total)
- **{rubric_criteria[3]['name'] if len(rubric_criteria) > 3 else 'Criterion 4'}:** 20 Marks
- **{rubric_criteria[4]['name'] if len(rubric_criteria) > 4 else 'Criterion 5'}:** 20 Marks

#### 3. Continuous Assessment (CA) Mark Conversion
Your final score out of 100 is converted to your Continuous Assessment mark:
- **CA Mark:** `round(Final Mark / 5)` out of 20 marks."""
        elif any(w in q_lower for w in ["copo", "co-po", "outcome", "po", "co"]):
            answer = f"""### 🎯 Course Outcome & Program Outcome (CO-PO) Mapping

For **{target_title}** ({target_type}):
- **Course Outcomes (CO):** Demonstrates understanding of core concepts in {target_asg.get('subject_name', 'Artificial Intelligence & Data Science')}, system architecture, and algorithmic design.
- **Program Outcomes (PO):**
  - **PO1 (Engineering Knowledge):** Mathematical and algorithmic foundations.
  - **PO2 (Problem Analysis):** Identification and formulation of complex engineering problems.
  - **PO3 (Design/Development of Solutions):** Architectural modeling and component integration.
  - **PO10 (Communication):** Technical documentation and oral defense articulation."""
        else:
            answer = f"""### 📘 Guidance for {target_num}: {target_title}

- **Subject:** {target_asg.get('subject_name', 'Artificial Intelligence & Data Science')}
- **Activity Category:** {target_type}
- **Overview:** {target_desc or 'Activity-Based Learning evaluation requiring comprehensive technical defense and structured reporting.'}
- **Deadline:** **{deadline_formatted}**

#### Key Steps for High Marks:
1. Review the **5 Rubric Criteria** (60 marks AI automated ground truth + 40 marks Mentor Viva).
2. Follow the **9 Mandatory Institutional Template Sections** to prevent format penalty deductions.
3. Submit your report in **.PDF**, **.DOCX**, or **.PPTX** format before the deadline."""

    retrieved_titles = [f"{target_num}: {target_title}", f"Rubric: {target_type}", "DAIT Institutional Template (9 Sections)"]
    return {
        "status": "success",
        "answer": answer.strip(),
        "source_assignment": f"{target_num}: {target_title}",
        "activity_type": target_type,
        "retrieved_context_titles": retrieved_titles
    }


# ------------------------------------------
# 5. SUBMISSION UPLOAD & ABL EVALUATION PIPELINE
# ------------------------------------------
@router.post("/submissions/humanize-check")
async def pre_submission_humanize_check(
    file: UploadFile = File(...),
    user: Dict[str, Any] = Depends(require_authenticated_user),
):
    """
    Mandatory pre-submission authenticity & humanization check.
    Accepts multipart file field named 'file' (PDF, DOCX, PPTX, TXT up to 25 MB).
    Never modifies the uploaded bytes and never passes empty/corrupt/image-only/short documents.
    """
    contents = await file.read()
    try:
        result = analyze_document_bytes(
            file_bytes=contents,
            filename=file.filename or "",
            db_path=str(DB_FILE),
            source_mime=file.content_type or "",
        )
        return result
    except HumanizationValidationError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail)


async def _process_submission_upload(
    assignment_id: str,
    reg_no: str,
    student_name: str,
    file: UploadFile,
    current_user: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    store = load_store()
    assignments = store.get("assignments", [])
    asg = next((a for a in assignments if a["id"] == assignment_id), None)

    if not asg:
        raise HTTPException(status_code=404, detail="Assignment not found.")

    # Strict Deadline Check
    now_iso = datetime.now().isoformat()
    is_expired = False
    deadline_str = asg.get("deadline") or asg.get("submission_deadline")
    if deadline_str:
        try:
            deadline_dt = datetime.fromisoformat(deadline_str.replace("Z", ""))
            is_expired = datetime.now() > deadline_dt
        except Exception:
            is_expired = now_iso > deadline_str

    if is_expired:
        raise HTTPException(
            status_code=403,
            detail="Portal Closed: The deadline for this assignment has expired. New submissions are no longer accepted.",
        )

    submissions = store.get("submissions", [])
    existing_idx = next(
        (
            i
            for i, s in enumerate(submissions)
            if s.get("assignment_id") == assignment_id
            and str(s.get("reg_no", "")).lower() == reg_no.lower()
        ),
        None,
    )
    if existing_idx is not None and submissions[existing_idx].get("isLocked"):
        raise HTTPException(
            status_code=403,
            detail="Submission is permanently locked as per institutional evaluation protocol.",
        )

    original_filename = file.filename or "submission.txt"
    file_ext = os.path.splitext(original_filename)[1].lower()
    if file_ext not in [".pdf", ".docx", ".pptx", ".txt"]:
        raise HTTPException(status_code=400, detail="Unsupported format. Accepts PDF, DOCX, PPTX, and TXT.")

    # Read untouched binary bytes into memory first; validate before touching disk or DB.
    contents = await file.read()
    try:
        humanize_result = analyze_document_bytes(
            file_bytes=contents,
            filename=original_filename,
            db_path=str(DB_FILE),
            source_mime=file.content_type or "",
        )
    except HumanizationValidationError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail)

    if not humanize_result.get("passed") or float(humanize_result.get("humanized_score", 0.0)) < 90.0:
        raise HTTPException(status_code=422, detail=REJECTION_DETAIL)

    exact_time_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    saved_filename = f"{reg_no}_{assignment_id}_{int(time.time())}_{uuid.uuid4().hex[:6]}{file_ext}"
    saved_path = str(SUBMISSIONS_DIR / saved_filename)

    with open(saved_path, "wb") as f:
        f.write(contents)

    # Legacy copy in UPLOAD_DIR for backward compatibility
    try:
        with open(str(UPLOAD_DIR / saved_filename), "wb") as f_leg:
            f_leg.write(contents)
    except Exception:
        pass

    extracted_text = DocumentParser.extract_text(saved_path)

    evaluation_result = RAGEvaluator.evaluate_submission(
        student_text=extracted_text,
        mentor_reference_key=asg.get("reference_key", ""),
        assignment_prompt=f"{asg.get('subject_name', '')} - {asg.get('topic_title', '')}",
        activity_type=asg.get("activity_type", "Case Study Analysis"),
    )

    evaluation_result["base_score"] = int(round(evaluation_result.get("base_score", 0)))
    evaluation_result["final_mark"] = int(round(evaluation_result.get("final_mark", 0)))
    evaluation_result["format_penalty"] = int(round(evaluation_result.get("format_penalty", 0)))
    evaluation_result["ca_mark"] = int(round(evaluation_result["final_mark"] / 5))

    mime_type, _ = get_mime_and_ext(original_filename)
    student_rec = next(
        (s for s in store.get("students", []) if str(s.get("reg_no", "")).lower() == reg_no.lower()),
        None,
    )
    resolved_dept = (
        (student_rec.get("department") if student_rec else None)
        or asg.get("department")
        or asg.get("subject_name")
        or (current_user.get("department") if current_user else None)
        or "Artificial Intelligence & Data Science"
    )
    sub_id = f"SUB_{int(time.time())}_{uuid.uuid4().hex[:6]}"
    sub_record = {
        "id": sub_id,
        "assignment_id": assignment_id,
        "reg_no": reg_no,
        "student_name": student_name,
        "department": resolved_dept,
        "filename": original_filename,
        "fileName": original_filename,
        "original_filename": original_filename,
        "stored_file_path": saved_path,
        "mime_type": mime_type,
        "file_extension": file_ext,
        "file_url": f"/uploads/submissions/{saved_filename}",
        "fileUrl": f"/uploads/submissions/{saved_filename}",
        "filePath": saved_path,
        "file_size": len(contents),
        "submitted_at": exact_time_str,
        "submittedAt": now_iso,
        "updated_at": now_iso,
        "updatedAt": now_iso,
        "evaluation": evaluation_result,
        "humanized_score": humanize_result["humanized_score"],
        "ai_score": humanize_result["ai_score"],
        "content_hash": humanize_result["content_hash"],
        "analyzer_version": humanize_result["analyzer_version"],
        "humanize_checked_at": humanize_result["checked_at"],
        "verification_status": "AI Evaluated (Pending Mentor Review)",
        "submissionStatus": "SUBMITTED",
        "isLocked": True,
        "human_override": None,
    }

    if existing_idx is not None:
        submissions[existing_idx] = sub_record
    else:
        submissions.append(sub_record)

    store["submissions"] = submissions
    save_store(store)
    upsert_submission_row(sub_record, db_path=str(DB_FILE))

    add_audit_log(
        student_name,
        "SUBMISSION_EVALUATED",
        f"RegNo: {reg_no} | Mark: {evaluation_result['final_mark']}/100 | Humanized: {humanize_result['humanized_score']:.1f}%",
    )
    sync_to_google_sheets_internal()

    return {"status": "success", "submission": sub_record, "data": sub_record}


@router.post("/submissions")
async def create_submission_canonical(
    assignment_id: str = Form(...),
    reg_no: Optional[str] = Form(None),
    student_name: Optional[str] = Form(None),
    studentId: Optional[str] = Form(None),
    file: UploadFile = File(...),
    current_user: Optional[Dict[str, Any]] = Depends(get_optional_authenticated_user),
):
    resolved_reg = (
        (reg_no or "").strip()
        or (studentId or "").strip()
        or (str(current_user.get("reg_no") or current_user.get("user_id") or "") if current_user else "")
    )
    if not resolved_reg:
        raise HTTPException(status_code=422, detail="Student register number (reg_no) is required.")
    resolved_name = (
        (student_name or "").strip()
        or (str(current_user.get("name") or "") if current_user else "")
        or resolved_reg
    )
    return await _process_submission_upload(
        assignment_id=assignment_id,
        reg_no=resolved_reg,
        student_name=resolved_name,
        file=file,
        current_user=current_user,
    )


@router.post("/submissions/{student_id}/upload")
async def upload_submission_by_student_id(
    student_id: str,
    assignment_id: str = Form(...),
    reg_no: Optional[str] = Form(None),
    student_name: Optional[str] = Form(None),
    file: UploadFile = File(...),
    current_user: Optional[Dict[str, Any]] = Depends(get_optional_authenticated_user),
):
    actual_reg_no = reg_no or student_id
    actual_student_name = student_name or (current_user.get("name") if current_user else None) or actual_reg_no
    return await _process_submission_upload(
        assignment_id=assignment_id,
        reg_no=actual_reg_no,
        student_name=actual_student_name,
        file=file,
        current_user=current_user,
    )


@router.post("/submissions/upload")
async def upload_submission(
    assignment_id: str = Form(...),
    reg_no: str = Form(...),
    student_name: str = Form(...),
    file: UploadFile = File(...),
    current_user: Optional[Dict[str, Any]] = Depends(get_optional_authenticated_user),
):
    return await _process_submission_upload(
        assignment_id=assignment_id,
        reg_no=reg_no,
        student_name=student_name,
        file=file,
        current_user=current_user,
    )


@router.get("/submissions/{student_id}")
def get_student_submission(student_id: str, assignment_id: Optional[str] = None):
    store = load_store()
    submissions = store.get("submissions", [])
    sub = next((
        s for s in submissions 
        if ((str(s.get("reg_no", "")).lower() == student_id.lower()) or 
            (s.get("id") == student_id) or 
            (str(s.get("studentId", "")).lower() == student_id.lower())) and 
           (not assignment_id or s.get("assignment_id") == assignment_id)
    ), None)

    if not sub or not sub.get("file_url"):
        raise HTTPException(status_code=404, detail="No submission content available for this student.")

    return {"data": sub, "submission": sub}


@router.get("/submissions")
def get_submissions(assignment_id: Optional[str] = None, reg_no: Optional[str] = None):
    store = load_store()
    subs = store.get("submissions", [])
    if assignment_id:
        subs = [s for s in subs if s.get("assignment_id") == assignment_id]
    if reg_no:
        subs = [s for s in subs if str(s.get("reg_no", "")).lower() == reg_no.lower()]
    return {"submissions": subs}


@router.delete("/submissions/{submission_id}")
def delete_submission(submission_id: str):
    store = load_store()
    submissions = store.get("submissions", [])
    
    sub = next((s for s in submissions if s.get("id") == submission_id), None)
    if sub and sub.get("isLocked"):
        raise HTTPException(status_code=403, detail="Cannot delete a locked submission.")
        
    filtered = [s for s in submissions if s.get("id") != submission_id]
    if len(filtered) == len(submissions):
        raise HTTPException(status_code=404, detail="Submission not found.")
    store["submissions"] = filtered
    save_store(store)
    delete_submission_row(submission_id, db_path=str(DB_FILE))
    add_audit_log("MENTOR/HOD", "SUBMISSION_DELETED", f"Deleted Submission ID: {submission_id}")
    sync_to_google_sheets_internal()
    return {"status": "success", "message": "Submission deleted successfully."}


@router.post("/submissions/bulk-delete")
def bulk_delete_submissions(req: BulkDeleteSubmissionsRequest):
    store = load_store()
    submissions = store.get("submissions", [])
    id_set = set(req.submission_ids)
    
    # Check for locks
    locked = [s for s in submissions if s.get("id") in id_set and s.get("isLocked")]
    if locked:
        raise HTTPException(status_code=403, detail=f"Cannot delete locked submissions: {', '.join([s['id'] for s in locked])}")

    filtered = [s for s in submissions if s.get("id") not in id_set]
    removed_count = len(submissions) - len(filtered)
    store["submissions"] = filtered
    save_store(store)
    for sid in req.submission_ids:
        delete_submission_row(sid, db_path=str(DB_FILE))
    add_audit_log("MENTOR/HOD", "SUBMISSIONS_BULK_DELETED", f"Bulk removed {removed_count} submissions: {', '.join(req.submission_ids)}")
    sync_to_google_sheets_internal()
    return {"status": "success", "message": f"Successfully removed {removed_count} submissions.", "removed_count": removed_count}


@router.put("/submissions/{student_id}/replace")
async def replace_submission_file(
    student_id: str,
    file: UploadFile = File(...),
    assignment_id: Optional[str] = Form(None)
):
    store = load_store()
    submissions = store.get("submissions", [])

    sub = next((
        s for s in submissions 
        if ((str(s.get("reg_no", "")).lower() == student_id.lower()) or 
            (s.get("id") == student_id) or 
            (str(s.get("studentId", "")).lower() == student_id.lower())) and 
           (not assignment_id or s.get("assignment_id") == assignment_id)
    ), None)

    if not sub:
        raise HTTPException(status_code=404, detail="Submission record not found.")

    if sub.get("isLocked"):
        raise HTTPException(status_code=403, detail="Cannot replace a locked submission.")

    original_filename = file.filename or "submission.txt"
    exact_time_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    file_ext = os.path.splitext(original_filename)[1].lower()
    if file_ext not in [".pdf", ".docx", ".pptx", ".txt"]:
        raise HTTPException(status_code=400, detail="Unsupported format. Accepts PDF, DOCX, PPTX, and TXT.")

    contents = await file.read()
    try:
        humanize_result = analyze_document_bytes(
            file_bytes=contents,
            filename=original_filename,
            db_path=str(DB_FILE),
            source_mime=file.content_type or "",
        )
    except HumanizationValidationError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail)

    if not humanize_result.get("passed") or float(humanize_result.get("humanized_score", 0.0)) < 90.0:
        raise HTTPException(status_code=422, detail=REJECTION_DETAIL)

    # Delete existing file from disk only after replacement file passes validation
    old_file_url = sub.get("file_url", "")
    if old_file_url:
        old_rel = old_file_url.replace("/uploads/", "")
        old_path = UPLOAD_DIR / old_rel
        if old_path.exists():
            try:
                old_path.unlink()
            except Exception as e:
                print("Failed to remove old file:", e)

    mime_type, _ = get_mime_and_ext(original_filename)
    saved_filename = f"sub_{int(time.time())}_{uuid.uuid4().hex[:6]}_{original_filename.replace(' ', '_')}"
    saved_path = str(SUBMISSIONS_DIR / saved_filename)

    with open(saved_path, "wb") as f:
        f.write(contents)

    # Legacy copy in UPLOAD_DIR
    try:
        with open(str(UPLOAD_DIR / saved_filename), "wb") as f_leg:
            f_leg.write(contents)
    except Exception:
        pass

    sub["filePath"] = saved_path
    sub["stored_file_path"] = saved_path
    sub["fileName"] = original_filename
    sub["filename"] = original_filename
    sub["original_filename"] = original_filename
    sub["mime_type"] = mime_type
    sub["file_extension"] = file_ext
    sub["file_url"] = f"/uploads/submissions/{saved_filename}"
    sub["fileUrl"] = f"/uploads/submissions/{saved_filename}"
    sub["file_size"] = len(contents)
    sub["humanized_score"] = humanize_result["humanized_score"]
    sub["ai_score"] = humanize_result["ai_score"]
    sub["content_hash"] = humanize_result["content_hash"]
    sub["analyzer_version"] = humanize_result["analyzer_version"]
    sub["humanize_checked_at"] = humanize_result["checked_at"]
    sub["submissionStatus"] = "UNDER_REVIEW"
    sub["verification_status"] = "UNDER_REVIEW"
    sub["score"] = None
    sub["evaluation"] = None
    sub["aiFeedback"] = None
    sub["human_override"] = None
    sub["is_mentor_evaluated"] = False
    sub["updatedAt"] = exact_time_str
    sub["updated_at"] = exact_time_str

    save_store(store)
    upsert_submission_row(sub, db_path=str(DB_FILE))
    add_audit_log(sub.get("student_name") or student_id, "SUBMISSION_REPLACED", f"Replaced file for RegNo: {sub.get('reg_no') or student_id}")
    sync_to_google_sheets_internal()

    return {
        "message": "File replaced successfully.",
        "data": sub,
        "status": "success",
        "submission": sub
    }


@router.delete("/submissions/{student_id}/file")
def delete_submission_file_endpoint(
    student_id: str,
    assignment_id: Optional[str] = None
):
    store = load_store()
    submissions = store.get("submissions", [])

    sub = next((
        s for s in submissions 
        if ((str(s.get("reg_no", "")).lower() == student_id.lower()) or 
            (s.get("id") == student_id) or 
            (str(s.get("studentId", "")).lower() == student_id.lower())) and 
           (not assignment_id or s.get("assignment_id") == assignment_id)
    ), None)

    if not sub:
        raise HTTPException(status_code=404, detail="Submission record not found.")

    if sub.get("isLocked"):
        raise HTTPException(
            status_code=403, 
            detail="Locked submission cannot be deleted as per institutional evaluation protocol."
        )

    old_file_url = sub.get("file_url", "")
    if old_file_url:
        old_rel = old_file_url.split("/uploads/")[-1]
        old_path = UPLOAD_DIR / old_rel
        if old_path.exists():
            try:
                old_path.unlink()
            except Exception as e:
                print("Failed to delete physical file:", e)

    exact_time_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    now_iso = datetime.now().isoformat()
    sub["filePath"] = None
    sub["fileName"] = None
    sub["file_url"] = None
    sub["fileUrl"] = None
    sub["filename"] = None
    sub["submissionStatus"] = "NOT_SUBMITTED"
    sub["verification_status"] = "NOT_SUBMITTED"
    sub["isLocked"] = False
    sub["score"] = None
    sub["evaluation"] = None
    sub["aiFeedback"] = None
    sub["human_override"] = None
    sub["is_mentor_evaluated"] = False
    sub["updatedAt"] = exact_time_str
    sub["updated_at"] = now_iso

    save_store(store)
    add_audit_log(sub.get("student_name") or student_id, "SUBMISSION_DELETED", f"Deleted submission file for RegNo: {sub.get('reg_no') or student_id}")
    sync_to_google_sheets_internal()

    return {
        "message": "Submission deleted successfully across student and mentor portals.",
        "status": "success",
        "submission": sub
    }


@router.get("/parse-document")
def parse_document_endpoint(file_url: str):
    clean_url = file_url.split("?")[0].split("#")[0]
    if "/uploads/" in clean_url:
        file_rel = clean_url.split("/uploads/")[-1]
    else:
        file_rel = clean_url.lstrip("/\\")

    file_path = UPLOAD_DIR / file_rel
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="Document file not found on disk.")

    try:
        extracted = DocumentParser.extract_text(str(file_path))
        ext = file_path.suffix.lower().lstrip(".")
        return {
            "status": "success",
            "filename": file_path.name,
            "file_type": ext,
            "text_content": extracted,
            "char_count": len(extracted)
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to parse document: {str(e)}")


def get_mime_and_ext(filename: str):
    ext = os.path.splitext(filename)[1].lower()
    mapping = {
        ".pdf": "application/pdf",
        ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        ".doc": "application/msword",
        ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        ".ppt": "application/vnd.ms-powerpoint",
        ".txt": "text/plain; charset=utf-8",
        ".png": "image/png",
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
    }
    return mapping.get(ext, "application/octet-stream"), ext

def find_submission(submission_id: str, store: dict):
    submissions = store.get("submissions", [])
    sub = next((
        s for s in submissions 
        if str(s.get("id")) == str(submission_id) or 
           str(s.get("reg_no", "")).lower() == str(submission_id).lower() or 
           str(s.get("studentId", "")).lower() == str(submission_id).lower()
    ), None)
    return sub

def get_submission_file_path(sub: dict) -> Optional[Path]:
    if sub.get("stored_file_path") and Path(sub["stored_file_path"]).exists():
        return Path(sub["stored_file_path"])
    if sub.get("filePath") and Path(sub["filePath"]).exists():
        return Path(sub["filePath"])
    
    file_rel = (sub.get("file_url") or sub.get("fileUrl") or "").replace("/uploads/", "").lstrip("/\\")
    if file_rel:
        for candidate in [
            UPLOAD_DIR / file_rel,
            SUBMISSIONS_DIR / file_rel,
            SUBMISSIONS_DIR / Path(file_rel).name,
            UPLOAD_DIR / Path(file_rel).name
        ]:
            if candidate.exists():
                return candidate
    return None

def attempt_convert_to_pdf(file_path: Path, cached_pdf: Path) -> bool:
    try:
        soffice = shutil.which("soffice")
        if not soffice:
            for candidate in [
                r"C:\Program Files\LibreOffice\program\soffice.exe",
                r"C:\Program Files (x86)\LibreOffice\program\soffice.exe"
            ]:
                if os.path.exists(candidate):
                    soffice = candidate
                    break
        if soffice:
            cmd = [soffice, "--headless", "--convert-to", "pdf", "--outdir", str(cached_pdf.parent), str(file_path)]
            subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=25)
            generated = cached_pdf.parent / f"{file_path.stem}.pdf"
            if generated.exists() and generated != cached_pdf:
                shutil.move(str(generated), str(cached_pdf))
            return cached_pdf.exists()
    except Exception as e:
        print("[Preview] PDF conversion error:", e)
    return False

@router.get("/submissions/{submission_id}/file")
def get_submission_file(submission_id: str):
    store = load_store()
    sub = find_submission(submission_id, store)
    if not sub:
        raise HTTPException(status_code=404, detail="Submission not found.")
    
    file_path = get_submission_file_path(sub)
    if not file_path or not file_path.exists():
        raise HTTPException(status_code=404, detail="Document file not found on disk.")
    
    original_filename = sub.get("original_filename") or sub.get("fileName") or sub.get("filename") or file_path.name
    media_type, _ = get_mime_and_ext(original_filename)
    
    return FileResponse(
        path=str(file_path),
        media_type=media_type,
        filename=original_filename,
        headers={
            "Content-Disposition": f'inline; filename="{original_filename}"',
            "Access-Control-Expose-Headers": "Content-Disposition, Content-Type, X-Preview-Mode"
        }
    )

@router.get("/submissions/{submission_id}/preview")
def get_submission_preview(submission_id: str):
    store = load_store()
    sub = find_submission(submission_id, store)
    if not sub:
        raise HTTPException(status_code=404, detail="Submission not found.")
    
    file_path = get_submission_file_path(sub)
    if not file_path or not file_path.exists():
        raise HTTPException(status_code=404, detail="Document file not found on disk.")
    
    original_filename = sub.get("original_filename") or sub.get("fileName") or sub.get("filename") or file_path.name
    media_type, file_ext = get_mime_and_ext(original_filename)
    
    # 1. PDF and TXT stream directly inline
    if file_ext in [".pdf", ".txt"]:
        return FileResponse(
            path=str(file_path),
            media_type=media_type,
            filename=original_filename,
            headers={
                "Content-Disposition": f'inline; filename="{original_filename}"',
                "Access-Control-Expose-Headers": "Content-Disposition, Content-Type, X-Preview-Mode"
            }
        )
    
    # 2. Check cached PDF preview for DOCX and PPTX
    cached_pdf = PREVIEWS_DIR / f"{sub.get('id', submission_id)}.pdf"
    if cached_pdf.exists():
        return FileResponse(
            path=str(cached_pdf),
            media_type="application/pdf",
            filename=f"{Path(original_filename).stem}.pdf",
            headers={
                "Content-Disposition": f'inline; filename="{Path(original_filename).stem}.pdf"',
                "Access-Control-Expose-Headers": "Content-Disposition, Content-Type, X-Preview-Mode"
            }
        )
    
    # 3. Attempt local conversion
    if attempt_convert_to_pdf(file_path, cached_pdf) and cached_pdf.exists():
        return FileResponse(
            path=str(cached_pdf),
            media_type="application/pdf",
            filename=f"{Path(original_filename).stem}.pdf",
            headers={
                "Content-Disposition": f'inline; filename="{Path(original_filename).stem}.pdf"',
                "Access-Control-Expose-Headers": "Content-Disposition, Content-Type, X-Preview-Mode"
            }
        )
    
    # 4. Graceful client-native fallback: return original binary with X-Preview-Mode: client-native
    return FileResponse(
        path=str(file_path),
        media_type=media_type,
        filename=original_filename,
        headers={
            "Content-Disposition": f'inline; filename="{original_filename}"',
            "X-Preview-Mode": "client-native",
            "Access-Control-Expose-Headers": "Content-Disposition, Content-Type, X-Preview-Mode"
        }
    )

@router.get("/submissions/download/{submission_id}")
@router.get("/submissions/{submission_id}/download")
def download_submission_file(submission_id: str):
    store = load_store()
    sub = find_submission(submission_id, store)
    if not sub:
        raise HTTPException(status_code=404, detail="Submission not found.")

    file_path = get_submission_file_path(sub)
    if not file_path or not file_path.exists():
        raise HTTPException(status_code=404, detail="File not found on disk.")

    original_filename = sub.get("original_filename") or sub.get("fileName") or sub.get("filename") or file_path.name
    media_type, _ = get_mime_and_ext(original_filename)
    return FileResponse(
        path=str(file_path),
        media_type=media_type,
        filename=original_filename,
        headers={
            "Content-Disposition": f'attachment; filename="{original_filename}"',
            "Access-Control-Expose-Headers": "Content-Disposition, Content-Type, X-Preview-Mode, X-Highlight-Count",
        },
    )


def _resolve_highlighted_manifest(
    submission_id: str,
    user: Dict[str, Any],
    force: bool = False,
) -> tuple[Dict[str, Any], Dict[str, Any]]:
    store = load_store()
    sub = find_submission(submission_id, store)
    if not sub:
        raise HTTPException(status_code=404, detail="Submission not found.")

    verify_submission_review_access(user, sub, store)

    file_path = get_submission_file_path(sub)
    if not file_path or not file_path.exists():
        raise HTTPException(status_code=404, detail="Original submission file not found on disk.")

    asg = next((a for a in store.get("assignments", []) if a.get("id") == sub.get("assignment_id")), None)
    try:
        manifest = generate_or_get_submission_highlights(
            submission=sub,
            source_path=file_path,
            highlighted_dir=HIGHLIGHTED_DIR,
            assignment=asg,
            force=force,
        )
    except HighlightGenerationError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail)

    return sub, manifest


@router.post("/submissions/{submission_id}/generate-highlights")
def generate_submission_highlights_endpoint(
    submission_id: str,
    force: bool = False,
    user: Dict[str, Any] = Depends(require_authenticated_user),
):
    sub, manifest = _resolve_highlighted_manifest(submission_id, user, force=force)
    add_audit_log(
        user.get("name") or user.get("role") or "FACULTY",
        "EVIDENCE_HIGHLIGHTS_GENERATED",
        f"SubID: {sub.get('id')} | Highlights: {manifest.get('highlight_count', 0)}",
    )
    return {
        "status": "success",
        "submission_id": manifest["submission_id"],
        "original_filename": manifest["original_filename"],
        "download_filename": manifest["download_filename"],
        "artifact_ext": manifest["artifact_ext"],
        "artifact_mime": manifest["artifact_mime"],
        "preview_mode": manifest["preview_mode"],
        "preview_format": manifest["preview_format"],
        "fallback_notice": manifest.get("fallback_notice"),
        "source_sha256": manifest["source_sha256"],
        "highlight_count": manifest["highlight_count"],
        "highlights": manifest["highlights"],
        "text": manifest.get("text", ""),
        "slides": manifest.get("slides"),
        "generated_at": manifest.get("generated_at"),
        "cached": manifest.get("cached", False),
        "has_preview_file": bool(manifest.get("preview_pdf_path") or manifest.get("artifact_path")),
    }


@router.get("/submissions/{submission_id}/highlighted-preview")
def get_highlighted_preview_endpoint(
    submission_id: str,
    asset: Optional[str] = None,
    user: Dict[str, Any] = Depends(require_authenticated_user),
):
    sub, manifest = _resolve_highlighted_manifest(submission_id, user, force=False)

    if asset == "file":
        preview_pdf = Path(manifest["preview_pdf_path"]) if manifest.get("preview_pdf_path") else None
        artifact_path = Path(manifest["artifact_path"]) if manifest.get("artifact_path") else None
        target = preview_pdf if (preview_pdf and preview_pdf.exists()) else artifact_path
        if not target or not target.exists():
            raise HTTPException(status_code=404, detail="Highlighted preview artifact not found.")
        media_type = "application/pdf" if target.suffix.lower() == ".pdf" else manifest["artifact_mime"]
        return FileResponse(
            path=str(target),
            media_type=media_type,
            filename=target.name,
            headers={
                "Content-Disposition": f'inline; filename="{target.name}"',
                "X-Preview-Mode": manifest["preview_format"],
                "X-Highlight-Count": str(manifest["highlight_count"]),
                "Access-Control-Expose-Headers": "Content-Disposition, Content-Type, X-Preview-Mode, X-Highlight-Count",
            },
        )

    return {
        "status": "success",
        "submission_id": manifest["submission_id"],
        "original_filename": manifest["original_filename"],
        "download_filename": manifest["download_filename"],
        "artifact_ext": manifest["artifact_ext"],
        "artifact_mime": manifest["artifact_mime"],
        "preview_mode": manifest["preview_mode"],
        "preview_format": manifest["preview_format"],
        "fallback_notice": manifest.get("fallback_notice"),
        "source_sha256": manifest["source_sha256"],
        "highlight_count": manifest["highlight_count"],
        "highlights": manifest["highlights"],
        "text": manifest.get("text", ""),
        "slides": manifest.get("slides"),
        "generated_at": manifest.get("generated_at"),
        "cached": manifest.get("cached", False),
        "has_preview_file": bool(manifest.get("preview_pdf_path") or manifest.get("artifact_path")),
    }


@router.get("/submissions/{submission_id}/download-highlighted")
def download_highlighted_submission_endpoint(
    submission_id: str,
    user: Dict[str, Any] = Depends(require_authenticated_user),
):
    _, manifest = _resolve_highlighted_manifest(submission_id, user, force=False)
    artifact_path = Path(manifest["artifact_path"])
    if not artifact_path.exists():
        raise HTTPException(status_code=404, detail="Highlighted artifact not found on disk.")
    dl_name = manifest["download_filename"]
    return FileResponse(
        path=str(artifact_path),
        media_type=manifest["artifact_mime"],
        filename=dl_name,
        headers={
            "Content-Disposition": f'attachment; filename="{dl_name}"',
            "X-Highlight-Count": str(manifest["highlight_count"]),
            "Access-Control-Expose-Headers": "Content-Disposition, Content-Type, X-Highlight-Count",
        },
    )


def convert_docx_to_html(file_path: str) -> str:
    try:
        import docx
        doc = docx.Document(file_path)
        html_parts = []
        for element in doc.element.body:
            tag = element.tag.split("}")[-1] if "}" in element.tag else element.tag
            if tag == "p":
                p = docx.text.paragraph.Paragraph(element, doc)
                text = p.text.strip()
                if not text:
                    continue
                style_name = (p.style.name if p.style else "").lower()
                
                run_html = []
                for r in p.runs:
                    r_text = html.escape(r.text)
                    if r.bold and r.italic:
                        r_text = f"<strong><em>{r_text}</em></strong>"
                    elif r.bold:
                        r_text = f"<strong>{r_text}</strong>"
                    elif r.italic:
                        r_text = f"<em>{r_text}</em>"
                    if r.underline:
                        r_text = f"<u>{r_text}</u>"
                    run_html.append(r_text)
                
                inner_text = "".join(run_html) if run_html else html.escape(text)
                
                if "heading 1" in style_name:
                    html_parts.append(f"<h1 class='text-2xl font-bold text-slate-900 border-b border-slate-200 pb-2 my-4'>{inner_text}</h1>")
                elif "heading 2" in style_name:
                    html_parts.append(f"<h2 class='text-xl font-bold text-slate-800 my-3'>{inner_text}</h2>")
                elif "heading 3" in style_name:
                    html_parts.append(f"<h3 class='text-lg font-semibold text-slate-800 my-2'>{inner_text}</h3>")
                elif "list" in style_name or "bullet" in style_name:
                    html_parts.append(f"<li class='text-slate-700 ml-4 list-disc my-1'>{inner_text}</li>")
                else:
                    html_parts.append(f"<p class='text-slate-700 leading-relaxed my-2'>{inner_text}</p>")
            
            elif tag == "tbl":
                tbl = docx.table.Table(element, doc)
                table_html = ["<div class='overflow-x-auto my-4'><table class='w-full text-left border-collapse border border-slate-300 text-xs'>"]
                for row_idx, row in enumerate(tbl.rows):
                    table_html.append("<tr class='border-b border-slate-200'>")
                    for cell in row.cells:
                        cell_text = html.escape(cell.text.strip())
                        if row_idx == 0:
                            table_html.append(f"<th class='bg-slate-100 p-2.5 font-bold border border-slate-300 text-slate-900'>{cell_text}</th>")
                        else:
                            table_html.append(f"<td class='p-2.5 border border-slate-300 text-slate-700'>{cell_text}</td>")
                    table_html.append("</tr>")
                table_html.append("</table></div>")
                html_parts.append("".join(table_html))

        return "\n".join(html_parts) if html_parts else "<p class='text-slate-500 italic'>No readable text found in document.</p>"
    except Exception as e:
        return f"<div class='p-4 bg-rose-50 text-rose-700 rounded-xl text-xs'>Failed to render DOCX: {html.escape(str(e))}</div>"


def convert_pptx_to_html(file_path: str) -> str:
    try:
        import pptx
        prs = pptx.Presentation(file_path)
        slides_html = []
        total_slides = len(prs.slides)

        for idx, slide in enumerate(prs.slides, start=1):
            slide_parts = [
                f"<div class='slide-card p-6 mb-6 rounded-2xl border border-slate-200 bg-white shadow-sm'>",
                f"<div class='flex items-center justify-between pb-2 border-b border-slate-100 mb-3'>",
                f"<span class='text-xs font-bold uppercase tracking-wider text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded-full border border-indigo-200'>Slide {idx} of {total_slides}</span>",
                f"</div>"
            ]

            title_shape = None
            if slide.shapes.title and slide.shapes.title.has_text_frame and slide.shapes.title.text.strip():
                title_shape = slide.shapes.title
                slide_parts.append(f"<h3 class='text-lg font-extrabold text-slate-900 mb-3'>{html.escape(title_shape.text.strip())}</h3>")

            body_texts = []
            for shape in slide.shapes:
                if shape == title_shape:
                    continue
                if shape.has_text_frame:
                    for paragraph in shape.text_frame.paragraphs:
                        p_text = paragraph.text.strip()
                        if p_text:
                            escaped_p = html.escape(p_text)
                            if paragraph.level > 0:
                                indent = paragraph.level * 18
                                body_texts.append(f"<div class='text-slate-600 text-sm my-1 flex items-start gap-2' style='margin-left: {indent}px'><span class='text-indigo-500 font-bold'>•</span><span>{escaped_p}</span></div>")
                            else:
                                body_texts.append(f"<p class='text-slate-700 text-sm my-1.5 leading-relaxed'>{escaped_p}</p>")
                elif shape.has_table:
                    tbl = shape.table
                    table_html = ["<div class='overflow-x-auto my-3'><table class='w-full text-left border-collapse border border-slate-300 text-xs'>"]
                    for r_idx, row in enumerate(tbl.rows):
                        table_html.append("<tr class='border-b border-slate-200'>")
                        for cell in row.cells:
                            c_text = html.escape(cell.text.strip())
                            if r_idx == 0:
                                table_html.append(f"<th class='bg-slate-100 p-2 font-bold border border-slate-300 text-slate-900'>{c_text}</th>")
                            else:
                                table_html.append(f"<td class='p-2 border border-slate-300 text-slate-700'>{c_text}</td>")
                        table_html.append("</tr>")
                    table_html.append("</table></div>")
                    body_texts.append("".join(table_html))

            if body_texts:
                slide_parts.append("".join(body_texts))
            else:
                slide_parts.append("<p class='text-xs text-slate-400 italic'>Visual / Media Slide</p>")

            slide_parts.append("</div>")
            slides_html.append("".join(slide_parts))

        return "\n".join(slides_html) if slides_html else "<p class='text-slate-500 italic'>Empty presentation.</p>"
    except Exception as e:
        return f"<div class='p-4 bg-rose-50 text-rose-700 rounded-xl text-xs'>Failed to render PPTX: {html.escape(str(e))}</div>"


@router.get("/documents/preview-html")
def get_document_preview_html(file_url: str):
    clean_url = file_url.split("?")[0].split("#")[0]
    if "/uploads/" in clean_url:
        file_rel = clean_url.split("/uploads/")[-1]
    else:
        file_rel = clean_url.lstrip("/\\")

    file_path = UPLOAD_DIR / file_rel
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="Requested document file not found on server.")

    ext = file_path.suffix.lower().lstrip(".")
    if ext == "docx":
        html_content = convert_docx_to_html(str(file_path))
    elif ext in ("pptx", "ppt"):
        html_content = convert_pptx_to_html(str(file_path))
    elif ext == "txt":
        try:
            with open(file_path, "r", encoding="utf-8", errors="ignore") as f:
                raw_text = f.read()
            html_content = f"<pre class='whitespace-pre-wrap font-mono text-xs leading-relaxed text-slate-800 bg-slate-50 p-6 rounded-xl border border-slate-200'>{html.escape(raw_text)}</pre>"
        except Exception as e:
            html_content = f"<p class='text-rose-600'>Error reading text file: {html.escape(str(e))}</p>"
    elif ext == "pdf":
        html_content = ""
    else:
        html_content = f"<p class='text-slate-500'>Document preview not supported for .{ext} format.</p>"

    return {
        "status": "success",
        "file_type": ext,
        "filename": file_path.name,
        "html_content": html_content
    }


# ------------------------------------------
# 6. REPORTS & EXPORTS
# ------------------------------------------
@router.get("/export/submissions-csv/{assignment_id}")
async def export_submissions_csv(assignment_id: str):
    store = load_store()
    submissions = store.get("submissions", [])
    students = store.get("students", [])
    
    student_dept_map = {s["reg_no"]: s.get("department", "Artificial Intelligence & Data Science") for s in students}

    if assignment_id == "ALL":
        filtered = submissions
    else:
        filtered = [s for s in submissions if s.get("assignment_id") == assignment_id]

    output = io.StringIO()
    writer = csv.writer(output)

    writer.writerow([
        "Register Number",
        "Student Name",
        "Department",
        "Submission Date & Time",
        "Mark (100 Scale)"
    ])

    for sub in filtered:
        raw_reg = str(sub.get("reg_no") or sub.get("register_number") or "N/A").strip()
        text_safe_reg = f'="{raw_reg}"' if raw_reg != "N/A" else "N/A"
        name = sub.get("student_name", "N/A")
        dept = sub.get("department") or student_dept_map.get(raw_reg, "Artificial Intelligence & Data Science")
        time_str = sub.get("submitted_at") or sub.get("submission_time") or "N/A"
        eval_data = sub.get("evaluation", {})
        mark = sub.get("final_mark", eval_data.get("final_mark", sub.get("marks", 0)))

        writer.writerow([text_safe_reg, name, dept, time_str, mark])

    output.seek(0)
    response = StreamingResponse(iter([output.getvalue()]), media_type="text/csv")
    response.headers["Content-Disposition"] = f"attachment; filename=Submissions_{assignment_id}.csv"
    return response


def build_consolidated_ledger_data(store: Dict[str, Any]) -> Dict[str, Any]:
    students = store.get("students", [])
    assignments = store.get("assignments", [])
    submissions = store.get("submissions", [])

    activity_map = {}
    for i in range(1, 6):
        act_key = f"Activity {i}"
        matched = next((a for a in assignments if a.get("assignment_number", "").strip().lower() == act_key.lower()), None)
        if not matched and i <= len(assignments):
            matched = assignments[i - 1]
        
        if matched:
            activity_map[act_key] = {
                "id": matched["id"],
                "assignment_number": act_key,
                "topic_title": matched.get("topic_title", f"Continuous Assessment Activity {i}"),
                "activity_type": matched.get("activity_type", "Standard ABL Rubric")
            }
        else:
            activity_map[act_key] = {
                "id": f"ASG_PENDING_{i}",
                "assignment_number": act_key,
                "topic_title": f"Activity {i} (Scheduled)",
                "activity_type": "Institutional Rubric"
            }

    students_ledger = []
    total_class_ca = 0
    total_valid_students = 0

    for st in students:
        reg_no = str(st.get("reg_no", "")).strip()
        student_name = st.get("name", "N/A")
        department = st.get("department", "Artificial Intelligence & Data Science")
        
        act_scores = {}
        act_statuses = {}
        total_ca = 0
        submitted_count = 0

        for i in range(1, 6):
            act_key = f"Activity {i}"
            act_info = activity_map[act_key]
            asg_id = act_info["id"]

            sub = next((
                s for s in submissions 
                if str(s.get("reg_no", "")).strip().lower() == reg_no.lower() and (
                    s.get("assignment_id") == asg_id or 
                    next((a for a in assignments if a["id"] == s.get("assignment_id") and a.get("assignment_number", "").strip().lower() == act_key.lower()), None) is not None
                )
            ), None)

            if sub:
                submitted_count += 1
                eval_data = sub.get("evaluation", {})
                if "ca_mark" in eval_data and eval_data["ca_mark"] is not None:
                    score = int(eval_data["ca_mark"])
                else:
                    final_m = float(eval_data.get("final_mark", sub.get("marks", 0)))
                    score = int(round(final_m / 5.0))
                status = sub.get("verification_status", "Submitted")
            else:
                score = 0
                status = "Not Submitted"

            act_scores[f"act_{i}"] = score
            act_statuses[f"act_{i}_status"] = status
            total_ca += score

        students_ledger.append({
            "reg_no": reg_no,
            "name": student_name,
            "department": department,
            "photo_url": st.get("photo_url", ""),
            "scores": act_scores,
            "statuses": act_statuses,
            "total_ca_score": total_ca,
            "submitted_count": submitted_count
        })

        if submitted_count > 0:
            total_class_ca += total_ca
            total_valid_students += 1

    class_avg = round(total_class_ca / max(1, total_valid_students), 1) if total_valid_students else 0.0

    return {
        "institution": "Dhaanish Ahmed Institute of Technology",
        "department": "Department of Artificial Intelligence & Data Science",
        "activity_map": activity_map,
        "students_ledger": students_ledger,
        "stats": {
            "total_students": len(students),
            "class_average_ca": class_avg,
            "active_activities_count": len([a for a in assignments if a])
        }
    }


@router.get("/reports/consolidated-ledger")
def get_consolidated_ledger():
    store = load_store()
    return build_consolidated_ledger_data(store)


@router.get("/export/consolidated-master-csv")
async def export_consolidated_master_csv():
    store = load_store()
    ledger_data = build_consolidated_ledger_data(store)
    activity_map = ledger_data["activity_map"]
    students_ledger = ledger_data["students_ledger"]

    output = io.StringIO()
    writer = csv.writer(output)

    writer.writerow([
        "Dhaanish Ahmed Institute of Technology - Department of Artificial Intelligence & Data Science - Autonomous Continuous Assessment Master Ledger"
    ])

    mapping_strs = []
    for i in range(1, 6):
        act = activity_map[f"Activity {i}"]
        mapping_strs.append(f"Act {i}: {act['activity_type']} ({act['topic_title']})")
    writer.writerow(["Rubric Activity Mapping: " + " | ".join(mapping_strs)])
    writer.writerow([])

    headers = [
        "Register Number",
        "Student Name",
        "Department",
        f"Activity 1 (20 Scale) [{activity_map['Activity 1']['activity_type']}]",
        f"Activity 2 (20 Scale) [{activity_map['Activity 2']['activity_type']}]",
        f"Activity 3 (20 Scale) [{activity_map['Activity 3']['activity_type']}]",
        f"Activity 4 (20 Scale) [{activity_map['Activity 4']['activity_type']}]",
        f"Activity 5 (20 Scale) [{activity_map['Activity 5']['activity_type']}]",
        "Total Internal Continuous Assessment Mark (100 Scale)"
    ]
    writer.writerow(headers)

    for st in students_ledger:
        raw_reg = str(st["reg_no"]).strip()
        text_safe_reg = f'="{raw_reg}"' if raw_reg != "N/A" else "N/A"
        scores = st["scores"]
        writer.writerow([
            text_safe_reg,
            st["name"],
            st["department"],
            scores["act_1"],
            scores["act_2"],
            scores["act_3"],
            scores["act_4"],
            scores["act_5"],
            st["total_ca_score"]
        ])

    output.seek(0)
    response = StreamingResponse(iter([output.getvalue()]), media_type="text/csv")
    response.headers["Content-Disposition"] = "attachment; filename=Consolidated_Master_ABL_Ledger.csv"
    return response


# ------------------------------------------
# 7. EVALUATION OVERRIDE & MENTOR ALLOCATION
# ------------------------------------------
@router.post("/evaluations/override")
def override_evaluation(override: MarkOverride):
    store = load_store()
    submissions = store.get("submissions", [])
    
    sub = next((s for s in submissions if s["id"] == override.submission_id), None)
    if not sub:
        raise HTTPException(status_code=404, detail="Submission not found.")

    sub["human_override"] = {
        "overridden_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        "base_score": override.new_base_score,
        "format_penalty": override.new_format_penalty,
        "final_mark": override.new_final_mark,
        "feedback": override.mentor_feedback
    }
    sub["verification_status"] = "Verified & Overridden by Mentor/HOD"
    
    sub["evaluation"]["final_mark"] = override.new_final_mark
    sub["evaluation"]["base_score"] = override.new_base_score
    sub["evaluation"]["format_penalty"] = override.new_format_penalty
    if override.mentor_feedback:
        sub["evaluation"]["strengths"].append(f"Faculty Note: {override.mentor_feedback}")

    save_store(store)
    upsert_submission_row(sub, db_path=str(DB_FILE))
    add_audit_log("MENTOR/HOD", "MARK_OVERRIDDEN", f"SubID: {sub['id']} | RegNo: {sub['reg_no']} | New Mark: {override.new_final_mark}/100")
    
    sync_to_google_sheets_internal()
    return {"status": "success", "submission": sub}


@router.post("/evaluations/mentor-mark")
def allocate_mentor_marks(data: MentorRubricInput):
    store = load_store()
    submissions = store.get("submissions", [])
    
    sub = next((s for s in submissions if s["id"] == data.submission_id), None)
    if not sub:
        raise HTTPException(status_code=404, detail="Submission not found.")

    eval_data = sub.setdefault("evaluation", {})
    criteria_scores = eval_data.setdefault("criteria_scores", {})
    
    for crit_key, score_val in data.mentor_scores.items():
        try:
            int_score = max(0, min(20, int(round(float(score_val)))))
        except (ValueError, TypeError):
            int_score = 0
        disc_level = "Excellent" if int_score >= 18 else ("Good" if int_score >= 14 else ("Satisfactory" if int_score >= 10 else ("Needs Improvement" if int_score >= 5 else "Unsatisfactory")))
        if crit_key in criteria_scores:
            criteria_scores[crit_key]["score"] = int_score
            criteria_scores[crit_key]["level"] = disc_level
            criteria_scores[crit_key]["evaluator"] = "MENTOR"
            criteria_scores[crit_key]["justification"] = "Allocated & verified by Faculty Mentor."
        else:
            criteria_scores[crit_key] = {
                "name": crit_key.replace("_", " ").title(),
                "score": int_score,
                "level": disc_level,
                "evaluator": "MENTOR",
                "justification": "Allocated & verified by Faculty Mentor."
            }

    total_base_score = sum(int(c.get("score", 0) or 0) for c in criteria_scores.values())
    format_pen = int(round(data.format_penalty if data.format_penalty is not None else eval_data.get("format_penalty", 0)))
    final_mark = int(max(0, total_base_score - format_pen))
    ca_mark = int(round(final_mark / 5.0))

    eval_data["base_score"] = total_base_score
    eval_data["format_penalty"] = format_pen
    eval_data["final_mark"] = final_mark
    eval_data["ca_mark"] = ca_mark
    eval_data["is_mentor_evaluated"] = True
    
    if data.mentor_feedback and data.mentor_feedback.strip():
        eval_data.setdefault("strengths", []).append(f"Faculty Mentor Feedback: {data.mentor_feedback.strip()}")

    sub["is_mentor_evaluated"] = True
    sub["verification_status"] = "Evaluated & Verified by Faculty"
    sub["mentor_evaluation"] = {
        "evaluated_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        "mentor_scores": data.mentor_scores,
        "mentor_feedback": data.mentor_feedback,
        "total_score": final_mark,
        "ca_score": ca_mark
    }

    save_store(store)
    upsert_submission_row(sub, db_path=str(DB_FILE))
    add_audit_log("FACULTY", "MENTOR_MARKS_ALLOCATED", f"SubID: {sub['id']} | RegNo: {sub['reg_no']} | Final Mark: {final_mark}/100 | CA: {ca_mark}/20")
    sync_to_google_sheets_internal()

    return {"status": "success", "submission": sub}


# ------------------------------------------
# 8. GOOGLE SHEETS LIVE SYNC
# ------------------------------------------
def sync_to_google_sheets_internal() -> Dict[str, Any]:
    store = load_store()
    students = store.get("students", [])
    assignments = store.get("assignments", [])
    submissions = store.get("submissions", [])

    gspread_status = "Synced Live to Google Sheets & Local Store"
    creds_path = BASE_DIR / "google_credentials.json"

    if gspread and creds_path.exists():
        try:
            scopes = ["https://www.googleapis.com/auth/spreadsheets", "https://www.googleapis.com/auth/drive"]
            creds = Credentials.from_service_account_file(str(creds_path), scopes=scopes)
            client = gspread.authorize(creds)
            
            sheet = client.open("MARK_ALLOCATOR_CENTRAL_DB")

            try:
                w_students = sheet.worksheet("Students")
            except Exception:
                w_students = sheet.add_worksheet(title="Students", rows="100", cols="10")
            
            s_rows = [["Register Number", "Full Name", "DOB", "Department", "Photo URL", "Added By (HOD/Mentor)", "Created Timestamp"]]
            for s in students:
                s_rows.append([
                    s["reg_no"],
                    s["name"],
                    s["dob"],
                    s.get("department", "Artificial Intelligence & Data Science"),
                    s.get("photo_url", ""),
                    s.get("added_by", "MENTOR"),
                    s.get("created_at", "")
                ])
            w_students.clear()
            w_students.update("A1", s_rows)

            for asg in assignments:
                sheet_title = f"Grades_{asg['id']}"
                try:
                    w_grades = sheet.worksheet(sheet_title)
                except Exception:
                    w_grades = sheet.add_worksheet(title=sheet_title, rows="100", cols="10")

                g_rows = [[
                    "Register Number", "Student Name", "Submission Date & Time",
                    "Base Score (100)", "Format Penalty", "Final Mark",
                    "Feedback Summary", "Status"
                ]]

                asg_subs = [sub for sub in submissions if sub["assignment_id"] == asg["id"]]
                for sub in asg_subs:
                    eval_data = sub.get("evaluation", {})
                    feedback_str = f"Strengths: {'; '.join(eval_data.get('strengths', []))} | Missing: {', '.join(eval_data.get('missing_concepts', []))}"
                    
                    g_rows.append([
                        sub.get("reg_no", ""),
                        sub.get("student_name", ""),
                        sub.get("submitted_at", ""),
                        eval_data.get("base_score", 0.0),
                        eval_data.get("format_penalty", 0.0),
                        eval_data.get("final_mark", 0.0),
                        feedback_str,
                        sub.get("verification_status", "AI Evaluated")
                    ])
                
                w_grades.clear()
                w_grades.update("A1", g_rows)

            gspread_status = "Google Sheets API (gspread) Sync Successful"
        except Exception as e:
            gspread_status = f"Local Cache Synced (GCP Account: {str(e)[:60]}...)"

    config = store.get("gspread_config", {})
    config["last_synced"] = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    config["status"] = gspread_status
    store["gspread_config"] = config
    save_store(store)
    
    return {"status": "success", "sync_details": gspread_status, "timestamp": config["last_synced"]}


@router.post("/sync/sheets")
def trigger_sync():
    res = sync_to_google_sheets_internal()
    add_audit_log("USER", "GOOGLE_SHEETS_SYNC", f"Status: {res['sync_details']}")
    return res


# ------------------------------------------
# 9. AUDIT LOGS & SYSTEM STATS
# ------------------------------------------
@router.get("/audit-logs")
def get_audit_logs():
    store = load_store()
    return {"logs": store.get("audit_logs", [])}


@router.get("/system/stats")
def get_system_stats():
    store = load_store()
    students = store.get("students", [])
    assignments = store.get("assignments", [])
    submissions = store.get("submissions", [])
    
    total_marks_given = [s["evaluation"]["final_mark"] for s in submissions if "evaluation" in s and "final_mark" in s["evaluation"]]
    avg_mark = round(sum(total_marks_given) / max(1, len(total_marks_given)), 2) if total_marks_given else 0.0
    
    return {
        "total_students": len(students),
        "total_assignments": len(assignments),
        "total_submissions": len(submissions),
        "average_evaluation_mark": avg_mark,
        "gspread_config": store.get("gspread_config", {}),
        "server_time": datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    }


# ==========================================
# MOUNT ROUTERS: BOTH '/api' PREFIX AND ROOT FALLBACK
# ==========================================
# Mount under /api (guarantees /api/auth/login, /api/students, /api/assignments, etc.)
app.include_router(router, prefix="/api")

# Mount under root fallback (guarantees /auth/login, /students, etc. also resolve)
app.include_router(router)

@app.get("/")
def root():
    return {
        "status": "online",
        "system": "EvaluX AI",
        "service": "Autonomous ABL Evaluation & Continuous Assessment Engine",
        "version": "3.2.0",
        "api_docs": "/docs"
    }

@app.get("/api/health")
def api_health():
    return {"status": "healthy", "service": "EvaluX AI API", "timestamp": datetime.now().isoformat()}

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
