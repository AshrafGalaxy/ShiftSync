import os
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware


def _load_local_env() -> None:
    """Load backend/.env without overriding existing process environment vars."""
    env_path = Path(__file__).resolve().parent / ".env"
    if not env_path.is_file():
        return
    for raw_line in env_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip().strip('"').strip("'")
        if key and key not in os.environ:
            os.environ[key] = value


_load_local_env()

from api.routes import router as timetable_router  # noqa: E402

_env = os.getenv("ENV", "dev").strip().lower()
_is_dev = _env == "dev"
_enable_docs = _is_dev or os.getenv("ENABLE_API_DOCS", "false").lower() == "true"

app = FastAPI(
    title="ShiftSync API",
    description="Intelligent CP-SAT Backend for Timetable Generation",
    version="1.0.0",
    docs_url="/docs" if _enable_docs else None,
    redoc_url="/redoc" if _enable_docs else None,
    openapi_url="/openapi.json" if _enable_docs else None,
)

# Parse comma-separated origins; reject wildcard when credentials are allowed
_raw_origins = os.getenv("ALLOWED_ORIGINS") or os.getenv("ALLOWED_ORIGIN") or "http://localhost:3000"
_allowed_origins = [o.strip() for o in _raw_origins.split(",") if o.strip() and o.strip() != "*"]
if not _allowed_origins:
    _allowed_origins = ["http://localhost:3000"]

app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization"],
)

app.include_router(timetable_router)


@app.get("/")
def read_root():
    return {
        "engine": "ShiftSync Core",
        "status": "Online",
        "solver": "Google OR-Tools CP-SAT",
    }


if __name__ == "__main__":
    import uvicorn

    _host = os.getenv("HOST", "127.0.0.1")
    _port = int(os.getenv("PORT", "8000"))
    uvicorn.run("main:app", host=_host, port=_port, reload=_is_dev)
