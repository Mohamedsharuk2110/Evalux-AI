import sys
from pathlib import Path

# Ensure Root Directory is in sys.path
BASE_DIR = Path(__file__).resolve().parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

# Re-export app and core modules from main for complete backward and forward compatibility
from main import (
    app,
    router,
    load_store,
    save_store,
    add_audit_log,
    init_db,
    DEFAULT_STUDENTS,
    STATIC_USERS,
    RAGEvaluator,
    DocumentParser,
    ABL_RUBRICS
)

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
