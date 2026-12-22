import logging
import os
import secrets
from typing import Any, Dict, Optional

import anyio
from fastapi import APIRouter, Depends, Header, HTTPException
from schemas.api_models import GenerationPayload
from services.validator import validate_input_payload
from solver.diagnostics import analyze as diagnose
from solver.engine import TimetableEngine

logger = logging.getLogger(__name__)

# Concurrency cap preventing CP-SAT requests from exhausting CPU/threadpool
_MAX_CONCURRENT_SOLVES = max(1, int(os.getenv("SOLVER_MAX_CONCURRENT", "2")))
_SERVER_MAX_TIME_SECONDS = max(1.0, float(os.getenv("SOLVER_MAX_TIME_CAP", "60.0")))
_SERVER_MAX_WORKERS = max(1, int(os.getenv("SOLVER_MAX_WORKERS", "8")))
_solve_semaphore = anyio.Semaphore(_MAX_CONCURRENT_SOLVES)


def verify_internal_auth(authorization: Optional[str] = Header(default=None)) -> None:
    expected = os.getenv("INTERNAL_API_SECRET", "").strip()
    env = os.getenv("ENV", "dev").strip().lower()

    if not expected:
        if env != "dev":
            logger.error("INTERNAL_API_SECRET is missing in non-dev environment")
            raise HTTPException(status_code=503, detail="Server authentication is not configured.")
        return

    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Unauthorized")

    provided = authorization[len("Bearer "):].strip()
    if not provided or not secrets.compare_digest(provided, expected):
        raise HTTPException(status_code=401, detail="Unauthorized")


router = APIRouter(
    prefix="/api/v1",
    tags=["timetable"],
    dependencies=[Depends(verify_internal_auth)],
)


@router.post(
    "/generate",
    summary="Generate a collision-free timetable via CP-SAT",
    response_description=(
        "Returns the scheduled matrix. Status is 'success', "
        "'success_with_overflow' (some classes got ghost-room), or raises 422 on INFEASIBLE."
    ),
)
async def generate_timetable(payload: GenerationPayload) -> Dict[str, Any]:
    """
    Pipeline:
    1. Pre-validate the payload (mathematical sanity checks).
    2. Cap solver resource parameters server-side and guard concurrency.
    3. Run the CP-SAT engine and return the scheduled matrix.
    """
    # Clamp client-supplied compute parameters to server-side ceilings
    prefs = payload.college_settings.solver_preferences
    prefs.max_time_seconds = min(prefs.max_time_seconds, _SERVER_MAX_TIME_SECONDS)
    prefs.num_search_workers = min(prefs.num_search_workers, _SERVER_MAX_WORKERS)

    # ── Step 1: Pre-generation validation ────────────────────────────────────
    is_valid, errors = validate_input_payload(payload)
    if not is_valid:
        raise HTTPException(status_code=400, detail={"validation_errors": errors})

    # ── Step 2: Engine execution (bounded concurrency) ───────────────────────
    try:
        _solve_semaphore.acquire_nowait()
    except anyio.WouldBlock:
        raise HTTPException(
            status_code=429,
            detail="Solver is currently busy. Please retry shortly.",
        )

    try:
        engine = TimetableEngine(data=payload)
        result = await anyio.to_thread.run_sync(engine.generate)

        if result["status"] == "model_invalid":
            raise HTTPException(
                status_code=500,
                detail={
                    "error": "MODEL_INVALID",
                    "message": "Solver model could not be compiled.",
                },
            )

        if result["status"] == "infeasible":
            diagnosis = diagnose(payload)
            raise HTTPException(
                status_code=422,
                detail={
                    "error": "INFEASIBLE",
                    "message": (
                        "Generation failed: constraints are mathematically infeasible "
                        "even after ghost-room fallback."
                    ),
                    "diagnosis": diagnosis,
                },
            )

        # ── Step 3: Return result (success or success_with_overflow) ──────────
        return result

    except HTTPException:
        raise
    except Exception:
        logger.exception("Unhandled solver error during /api/v1/generate")
        raise HTTPException(
            status_code=500,
            detail={"error": "INTERNAL_ERROR", "message": "Internal server error."},
        )
    finally:
        _solve_semaphore.release()


@router.post(
    "/readiness",
    summary="Check Pre-Flight Readiness of the Master Data",
    response_description="Returns a readiness score and any blocking issues.",
)
async def check_readiness(payload: GenerationPayload) -> Dict[str, Any]:
    """
    Predictive Pre-Flight check to eliminate 'hit and trial'.
    Analyzes the data for mathematical impossibilities (room limits, faculty limits, overlap).
    """
    is_valid, errors = validate_input_payload(payload)
    if not is_valid:
        return {
            "ready": False,
            "score": 0,
            "issues": [{"type": "VALIDATION_ERROR", "message": e} for e in errors],
        }

    diagnosis = diagnose(payload)
    critical_issues = diagnosis.get("critical", [])
    warnings = diagnosis.get("warnings", [])
    all_issues = critical_issues + warnings

    score = 100 - (len(critical_issues) * 20) - (len(warnings) * 5)
    score = max(0, score)

    return {
        "ready": len(critical_issues) == 0,
        "score": score,
        "critical": critical_issues,
        "warnings": warnings,
        "total_issues": len(all_issues),
    }


@router.post(
    "/substitute-search",
    summary="Find available substitutes for a given day/time slot",
)
async def find_substitute(time_index: int, day: str, payload: GenerationPayload) -> Dict[str, Any]:
    """
    Intelligent Substitution Search.
    Filters faculty by:
    1. Shift coverage at time_index.
    2. Free-slot availability at [day, time_index].
    """
    available_subs = []

    valid_shift_faculty = [f for f in payload.faculty if time_index in f.shift]

    busy_faculty_ids = set()
    busy_faculty_names = set()
    for slot in payload.active_schedule:
        slot_day = str(slot.get("day", "")).strip().lower()
        slot_time = slot.get("time_slot", slot.get("time"))
        if slot_day == day.strip().lower() and str(slot_time) == str(time_index):
            if slot.get("faculty_id"):
                busy_faculty_ids.add(str(slot["faculty_id"]))
            if slot.get("faculty_name"):
                busy_faculty_names.add(str(slot["faculty_name"]).strip().lower())
            if slot.get("faculty"):
                busy_faculty_names.add(str(slot["faculty"]).strip().lower())

    for f in valid_shift_faculty:
        if f.id in busy_faculty_ids or f.name.strip().lower() in busy_faculty_names:
            continue
        total_load = sum(getattr(w, "hours", 0) for w in f.workload)
        available_subs.append({
            "faculty_id": f.id,
            "name": f.name,
            "current_load": total_load,
            "status": "Available & On Shift",
        })

    return {
        "query": {"day": day, "time": time_index},
        "filtered_by_schedule": len(payload.active_schedule) > 0,
        "available_substitutes": available_subs,
    }
