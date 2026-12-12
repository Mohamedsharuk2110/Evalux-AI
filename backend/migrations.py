"""
EvaluX AI — Additive Database Migration & Repository Helpers
Compatible with SQLite (default) and PostgreSQL (via DATABASE_URL).

All schema updates are strictly additive and idempotent:
- Never drops tables or deletes rows.
- Historical rows keep unknown scores as SQL NULL (`None` in Python).
- Supports CLI execution: `python -m backend.migrations --db evalux.db`
"""

from __future__ import annotations

import argparse
import json
import os
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

BASE_DIR = Path(__file__).resolve().parent.parent

SUBMISSION_ADDITIVE_COLUMNS: List[Tuple[str, str]] = [
    ("original_filename", "TEXT"),
    ("stored_file_path", "TEXT"),
    ("mime_type", "TEXT"),
    ("file_extension", "TEXT"),
    ("content_hash", "TEXT"),
    ("humanized_score", "DOUBLE PRECISION"),
    ("ai_score", "DOUBLE PRECISION"),
    ("analyzer_version", "TEXT"),
    ("humanize_checked_at", "TEXT"),
    ("highlighted_artifact_path", "TEXT"),
    ("highlights_json", "TEXT"),
]


def resolve_db_target(
    db_path: Optional[str | Path] = None,
    database_url: Optional[str] = None,
) -> Tuple[str, str]:
    """Return ('postgresql', url) or ('sqlite', path_str)."""
    url = (database_url if database_url is not None else os.getenv("DATABASE_URL", "")).strip()
    if url.startswith(("postgresql://", "postgres://")):
        return "postgresql", url
    if db_path is not None:
        return "sqlite", str(db_path)
    env_db = os.getenv("EVALUX_DB_PATH", "").strip()
    if env_db:
        return "sqlite", env_db
    return "sqlite", str(BASE_DIR / "evalux.db")


def _connect(engine: str, target: str):
    if engine == "postgresql":
        try:
            import psycopg  # type: ignore

            return psycopg.connect(target)
        except ImportError:
            try:
                import psycopg2  # type: ignore

                return psycopg2.connect(target)
            except ImportError as exc:
                raise RuntimeError(
                    "PostgreSQL DATABASE_URL configured, but neither psycopg nor psycopg2 is installed."
                ) from exc

    db_file = Path(target)
    if target != ":memory:":
        db_file.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(target, timeout=30.0)
    conn.row_factory = sqlite3.Row
    try:
        conn.execute("PRAGMA busy_timeout = 30000")
    except Exception:
        pass
    return conn


def _placeholder(engine: str) -> str:
    return "%s" if engine == "postgresql" else "?"


def _existing_columns(cursor, engine: str, table_name: str) -> set[str]:
    if engine == "postgresql":
        cursor.execute(
            """
            SELECT column_name
            FROM information_schema.columns
            WHERE table_schema = current_schema() AND table_name = %s
            """,
            (table_name,),
        )
        return {row[0] for row in cursor.fetchall()}
    cursor.execute(f"PRAGMA table_info({table_name})")
    rows = cursor.fetchall()
    return {row[1] if not isinstance(row, sqlite3.Row) else row["name"] for row in rows}


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def generate_schema_statements(engine: str = "sqlite") -> List[str]:
    """Expose DDL statements cleanly for inspection and SQLite/PostgreSQL verification."""
    serial_pk = (
        "id SERIAL PRIMARY KEY"
        if engine == "postgresql"
        else "id INTEGER PRIMARY KEY AUTOINCREMENT"
    )
    return [
        """
        CREATE TABLE IF NOT EXISTS schema_migrations (
            version TEXT PRIMARY KEY,
            applied_at TEXT NOT NULL
        )
        """.strip(),
        """
        CREATE TABLE IF NOT EXISTS students (
            reg_no TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            dob TEXT,
            department TEXT,
            photo_url TEXT,
            added_by TEXT,
            created_at TEXT
        )
        """.strip(),
        """
        CREATE TABLE IF NOT EXISTS assignments (
            id TEXT PRIMARY KEY,
            subject_name TEXT,
            assignment_number TEXT,
            activity_type TEXT,
            topic_title TEXT,
            description TEXT,
            announcement_date TEXT,
            deadline TEXT,
            reference_key TEXT,
            sheet_url TEXT
        )
        """.strip(),
        """
        CREATE TABLE IF NOT EXISTS submissions (
            id TEXT PRIMARY KEY,
            assignment_id TEXT,
            reg_no TEXT,
            student_name TEXT,
            filename TEXT,
            file_url TEXT,
            file_path TEXT,
            submitted_at TEXT,
            final_mark INTEGER,
            data TEXT
        )
        """.strip(),
        f"""
        CREATE TABLE IF NOT EXISTS audit_logs (
            {serial_pk},
            timestamp TEXT,
            "user" TEXT,
            action TEXT,
            details TEXT
        )
        """.strip()
        if engine == "postgresql"
        else f"""
        CREATE TABLE IF NOT EXISTS audit_logs (
            {serial_pk},
            timestamp TEXT,
            user TEXT,
            action TEXT,
            details TEXT
        )
        """.strip(),
        """
        CREATE TABLE IF NOT EXISTS mentors (
            id TEXT PRIMARY KEY,
            user_id TEXT UNIQUE,
            name TEXT,
            department TEXT,
            password TEXT,
            status TEXT,
            created_by TEXT,
            created_at TEXT
        )
        """.strip(),
        """
        CREATE TABLE IF NOT EXISTS humanization_checks (
            content_hash TEXT NOT NULL,
            analyzer_version TEXT NOT NULL,
            humanized_score DOUBLE PRECISION NOT NULL,
            ai_score DOUBLE PRECISION NOT NULL,
            passed INTEGER NOT NULL,
            flagged_sections_json TEXT NOT NULL,
            word_count INTEGER NOT NULL,
            char_count INTEGER NOT NULL,
            provider_used TEXT NOT NULL,
            source_mime TEXT,
            created_at TEXT NOT NULL,
            PRIMARY KEY (content_hash, analyzer_version)
        )
        """.strip(),
        """
        CREATE TABLE IF NOT EXISTS highlight_artifacts (
            submission_id TEXT PRIMARY KEY,
            content_hash TEXT,
            evidence_hash TEXT,
            artifact_path TEXT NOT NULL,
            artifact_ext TEXT NOT NULL,
            artifact_mime TEXT NOT NULL,
            preview_pdf_path TEXT,
            highlights_json TEXT NOT NULL,
            created_at TEXT NOT NULL
        )
        """.strip(),
    ]


def run_migrations(
    db_path: Optional[str | Path] = None,
    database_url: Optional[str] = None,
) -> Dict[str, Any]:
    """Run idempotent additive migrations on SQLite or PostgreSQL."""
    engine, target = resolve_db_target(db_path=db_path, database_url=database_url)
    ph = _placeholder(engine)
    conn = _connect(engine, target)
    added_columns: List[str] = []

    try:
        cursor = conn.cursor()

        # 1. Base & new additive tables
        for stmt in generate_schema_statements(engine):
            cursor.execute(stmt)
        conn.commit()

        # 2. Additive columns on submissions (historical rows get NULL)
        existing_sub_cols = _existing_columns(cursor, engine, "submissions")
        for col_name, col_type in SUBMISSION_ADDITIVE_COLUMNS:
            if col_name not in existing_sub_cols:
                cursor.execute(f"ALTER TABLE submissions ADD COLUMN {col_name} {col_type}")
                added_columns.append(col_name)
        conn.commit()

        # 3. Record applied migration markers idempotently
        now_ts = _now_iso()
        for version in ("001_initial_schema", "002_humanization_and_highlights"):
            cursor.execute(
                f"""
                INSERT INTO schema_migrations (version, applied_at)
                VALUES ({ph}, {ph})
                ON CONFLICT (version) DO NOTHING
                """,
                (version, now_ts),
            )
        conn.commit()

        final_cols = sorted(_existing_columns(cursor, engine, "submissions"))
        return {
            "engine": engine,
            "target": target,
            "added_columns": added_columns,
            "submission_columns": final_cols,
        }
    finally:
        conn.close()


def get_cached_humanization_check(
    content_hash: str,
    analyzer_version: str,
    db_path: Optional[str | Path] = None,
    database_url: Optional[str] = None,
) -> Optional[Dict[str, Any]]:
    engine, target = resolve_db_target(db_path=db_path, database_url=database_url)
    ph = _placeholder(engine)
    conn = _connect(engine, target)
    try:
        cursor = conn.cursor()
        cursor.execute(
            f"""
            SELECT content_hash, analyzer_version, humanized_score, ai_score, passed,
                   flagged_sections_json, word_count, char_count, provider_used, source_mime, created_at
            FROM humanization_checks
            WHERE content_hash = {ph} AND analyzer_version = {ph}
            """,
            (content_hash, analyzer_version),
        )
        row = cursor.fetchone()
        if not row:
            return None
        if isinstance(row, sqlite3.Row):
            flagged = json.loads(row["flagged_sections_json"] or "[]")
            return {
                "content_hash": row["content_hash"],
                "analyzer_version": row["analyzer_version"],
                "humanized_score": round(float(row["humanized_score"]), 1),
                "ai_score": round(float(row["ai_score"]), 1),
                "passed": bool(row["passed"]),
                "flagged_sections": flagged,
                "word_count": int(row["word_count"]),
                "char_count": int(row["char_count"]),
                "provider_used": row["provider_used"],
                "source_mime": row["source_mime"],
                "created_at": row["created_at"],
            }
        flagged = json.loads(row[5] or "[]")
        return {
            "content_hash": row[0],
            "analyzer_version": row[1],
            "humanized_score": round(float(row[2]), 1),
            "ai_score": round(float(row[3]), 1),
            "passed": bool(row[4]),
            "flagged_sections": flagged,
            "word_count": int(row[6]),
            "char_count": int(row[7]),
            "provider_used": row[8],
            "source_mime": row[9],
            "created_at": row[10],
        }
    except Exception:
        return None
    finally:
        conn.close()


def save_humanization_check(
    record: Dict[str, Any],
    db_path: Optional[str | Path] = None,
    database_url: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Persist authoritative humanization check result using ON CONFLICT DO NOTHING
    so concurrent checks on identical content_hash + analyzer_version never conflict.
    Always returns the authoritative stored row.
    """
    run_migrations(db_path=db_path, database_url=database_url)
    engine, target = resolve_db_target(db_path=db_path, database_url=database_url)
    ph = _placeholder(engine)
    conn = _connect(engine, target)
    try:
        cursor = conn.cursor()
        cursor.execute(
            f"""
            INSERT INTO humanization_checks (
                content_hash, analyzer_version, humanized_score, ai_score, passed,
                flagged_sections_json, word_count, char_count, provider_used, source_mime, created_at
            ) VALUES ({ph}, {ph}, {ph}, {ph}, {ph}, {ph}, {ph}, {ph}, {ph}, {ph}, {ph})
            ON CONFLICT (content_hash, analyzer_version) DO NOTHING
            """,
            (
                record["content_hash"],
                record["analyzer_version"],
                round(float(record["humanized_score"]), 1),
                round(float(record["ai_score"]), 1),
                1 if record.get("passed") else 0,
                json.dumps(record.get("flagged_sections") or [], ensure_ascii=False),
                int(record.get("word_count") or 0),
                int(record.get("char_count") or 0),
                str(record.get("provider_used") or "local-heuristic"),
                str(record.get("source_mime") or ""),
                str(record.get("created_at") or _now_iso()),
            ),
        )
        conn.commit()
    finally:
        conn.close()

    stored = get_cached_humanization_check(
        record["content_hash"],
        record["analyzer_version"],
        db_path=db_path,
        database_url=database_url,
    )
    return stored or record


def upsert_submission_row(
    sub: Dict[str, Any],
    db_path: Optional[str | Path] = None,
    database_url: Optional[str] = None,
) -> None:
    """Persist a submission record to SQLite/PostgreSQL cleanly alongside JSON store."""
    run_migrations(db_path=db_path, database_url=database_url)
    engine, target = resolve_db_target(db_path=db_path, database_url=database_url)
    ph = _placeholder(engine)
    conn = _connect(engine, target)
    try:
        eval_data = sub.get("evaluation") or {}
        final_mark = eval_data.get("final_mark", sub.get("score"))
        if final_mark is not None:
            try:
                final_mark = int(round(float(final_mark)))
            except Exception:
                final_mark = None

        humanized_score = sub.get("humanized_score")
        ai_score = sub.get("ai_score")
        if humanized_score is not None:
            humanized_score = round(float(humanized_score), 1)
        if ai_score is not None:
            ai_score = round(float(ai_score), 1)

        highlights_json = (
            json.dumps(sub["highlights"], ensure_ascii=False)
            if sub.get("highlights") is not None
            else None
        )

        cursor = conn.cursor()
        cursor.execute(
            f"""
            INSERT INTO submissions (
                id, assignment_id, reg_no, student_name, filename, file_url, file_path,
                submitted_at, final_mark, data,
                original_filename, stored_file_path, mime_type, file_extension,
                content_hash, humanized_score, ai_score, analyzer_version,
                humanize_checked_at, highlighted_artifact_path, highlights_json
            ) VALUES (
                {ph}, {ph}, {ph}, {ph}, {ph}, {ph}, {ph},
                {ph}, {ph}, {ph},
                {ph}, {ph}, {ph}, {ph},
                {ph}, {ph}, {ph}, {ph},
                {ph}, {ph}, {ph}
            )
            ON CONFLICT (id) DO UPDATE SET
                assignment_id = EXCLUDED.assignment_id,
                reg_no = EXCLUDED.reg_no,
                student_name = EXCLUDED.student_name,
                filename = EXCLUDED.filename,
                file_url = EXCLUDED.file_url,
                file_path = EXCLUDED.file_path,
                submitted_at = EXCLUDED.submitted_at,
                final_mark = EXCLUDED.final_mark,
                data = EXCLUDED.data,
                original_filename = EXCLUDED.original_filename,
                stored_file_path = EXCLUDED.stored_file_path,
                mime_type = EXCLUDED.mime_type,
                file_extension = EXCLUDED.file_extension,
                content_hash = EXCLUDED.content_hash,
                humanized_score = EXCLUDED.humanized_score,
                ai_score = EXCLUDED.ai_score,
                analyzer_version = EXCLUDED.analyzer_version,
                humanize_checked_at = EXCLUDED.humanize_checked_at,
                highlighted_artifact_path = COALESCE(EXCLUDED.highlighted_artifact_path, submissions.highlighted_artifact_path),
                highlights_json = COALESCE(EXCLUDED.highlights_json, submissions.highlights_json)
            """,
            (
                str(sub.get("id")),
                sub.get("assignment_id"),
                sub.get("reg_no"),
                sub.get("student_name"),
                sub.get("filename") or sub.get("fileName"),
                sub.get("file_url") or sub.get("fileUrl"),
                sub.get("filePath") or sub.get("stored_file_path"),
                sub.get("submitted_at"),
                final_mark,
                json.dumps(sub, ensure_ascii=False),
                sub.get("original_filename") or sub.get("filename") or sub.get("fileName"),
                sub.get("stored_file_path") or sub.get("filePath"),
                sub.get("mime_type"),
                sub.get("file_extension"),
                sub.get("content_hash"),
                humanized_score,
                ai_score,
                sub.get("analyzer_version"),
                sub.get("humanize_checked_at"),
                sub.get("highlighted_artifact_path"),
                highlights_json,
            ),
        )
        conn.commit()
    finally:
        conn.close()


def delete_submission_row(
    submission_id: str,
    db_path: Optional[str | Path] = None,
    database_url: Optional[str] = None,
) -> None:
    engine, target = resolve_db_target(db_path=db_path, database_url=database_url)
    ph = _placeholder(engine)
    conn = _connect(engine, target)
    try:
        cursor = conn.cursor()
        cursor.execute(f"DELETE FROM submissions WHERE id = {ph}", (str(submission_id),))
        conn.commit()
    except Exception:
        pass
    finally:
        conn.close()


def list_submission_rows(
    db_path: Optional[str | Path] = None,
    database_url: Optional[str] = None,
) -> List[Dict[str, Any]]:
    """
    Read submissions from SQLite/PostgreSQL.
    Preserves historical records; missing scores remain None (JSON null).
    """
    engine, target = resolve_db_target(db_path=db_path, database_url=database_url)
    conn = _connect(engine, target)
    try:
        cursor = conn.cursor()
        existing_cols = _existing_columns(cursor, engine, "submissions")
        if not existing_cols:
            return []
        cursor.execute("SELECT * FROM submissions")
        rows = cursor.fetchall()
        results: List[Dict[str, Any]] = []
        for row in rows:
            if isinstance(row, sqlite3.Row):
                row_dict = dict(row)
            else:
                col_names = [desc[0] for desc in cursor.description]
                row_dict = dict(zip(col_names, row))

            parsed: Dict[str, Any] = {}
            raw_data = row_dict.get("data")
            if raw_data:
                try:
                    loaded = json.loads(raw_data)
                    if isinstance(loaded, dict):
                        parsed = loaded
                except Exception:
                    parsed = {}

            # Overlay SQL columns cleanly without overwriting known parsed evaluation blobs
            merged: Dict[str, Any] = {
                **parsed,
                "id": parsed.get("id") or row_dict.get("id"),
                "assignment_id": parsed.get("assignment_id") or row_dict.get("assignment_id"),
                "reg_no": parsed.get("reg_no") or row_dict.get("reg_no"),
                "student_name": parsed.get("student_name") or row_dict.get("student_name"),
                "filename": parsed.get("filename") or row_dict.get("filename") or row_dict.get("original_filename"),
                "fileName": parsed.get("fileName") or row_dict.get("filename") or row_dict.get("original_filename"),
                "original_filename": parsed.get("original_filename") or row_dict.get("original_filename") or row_dict.get("filename"),
                "file_url": parsed.get("file_url") or row_dict.get("file_url"),
                "fileUrl": parsed.get("fileUrl") or parsed.get("file_url") or row_dict.get("file_url"),
                "filePath": parsed.get("filePath") or row_dict.get("file_path") or row_dict.get("stored_file_path"),
                "stored_file_path": parsed.get("stored_file_path") or row_dict.get("stored_file_path") or row_dict.get("file_path"),
                "mime_type": parsed.get("mime_type") or row_dict.get("mime_type"),
                "file_extension": parsed.get("file_extension") or row_dict.get("file_extension"),
                "submitted_at": parsed.get("submitted_at") or row_dict.get("submitted_at"),
            }

            if "evaluation" not in merged or merged["evaluation"] is None:
                if row_dict.get("final_mark") is not None:
                    merged["evaluation"] = {"final_mark": row_dict.get("final_mark")}

            # Historical scores default explicitly to None (null), never coerced to 0
            h_score = row_dict.get("humanized_score")
            if h_score is None:
                h_score = parsed.get("humanized_score")
            a_score = row_dict.get("ai_score")
            if a_score is None:
                a_score = parsed.get("ai_score")

            merged["humanized_score"] = round(float(h_score), 1) if h_score is not None else None
            merged["ai_score"] = round(float(a_score), 1) if a_score is not None else None
            merged["content_hash"] = row_dict.get("content_hash") or parsed.get("content_hash")
            merged["analyzer_version"] = row_dict.get("analyzer_version") or parsed.get("analyzer_version")
            merged["humanize_checked_at"] = row_dict.get("humanize_checked_at") or parsed.get("humanize_checked_at")

            results.append(merged)
        return results
    except Exception:
        return []
    finally:
        conn.close()


def _cli() -> None:
    parser = argparse.ArgumentParser(description="Run EvaluX AI additive database migrations.")
    parser.add_argument("--db", dest="db_path", default=None, help="Path to SQLite database file.")
    parser.add_argument("--database-url", dest="database_url", default=None, help="PostgreSQL DATABASE_URL.")
    args = parser.parse_args()
    res = run_migrations(db_path=args.db_path, database_url=args.database_url)
    print(json.dumps(res, indent=2))


if __name__ == "__main__":
    _cli()
