import logging
import os
import secrets
from typing import Any, Dict, List, Optional

import anyio
from fastapi import APIRouter, Depends, Header, HTTPException

from schemas.api_models import GenerationPayload
from services.schedule_utils import (
    build_lunch_map,
    canonical_days_and_slots,
    day_prefix_key,
    faculty_blocked_set,
    get_lunch_for_day,
    normalize_day,
)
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


def _run_solver(payload: GenerationPayload) -> Dict[str, Any]:
    engine = TimetableEngine(data=payload)
    return engine.generate()


def _parse_slot_hour(raw_time: Any) -> Optional[int]:
    if raw_time is None or isinstance(raw_time, bool):
        return None
    if isinstance(raw_time, int):
        return raw_time
    if isinstance(raw_time, float) and raw_time.is_integer():
        return int(raw_time)
    text = str(raw_time).strip()
    if not text:
        return None
    try:
        return int(text.split(":", 1)[0])
    except ValueError:
        try:
            fval = float(text)
            return int(fval) if fval.is_integer() else None
        except ValueError:
            return None


@router.post(
    "/generate",
    summary="Generate a collision-free timetable via CP-SAT",
    response_description=(
        "Returns the scheduled matrix. Status is 'success', "
        "'success_with_overflow' (some classes got ghost-room), "
        "422 on INFEASIBLE, or 504 on TIMEOUT."
    ),
)
async def generate_timetable(payload: GenerationPayload) -> Dict[str, Any]:
    """
    Pipeline:
    1. Pre-validate the payload (mathematical sanity checks).
    2. Cap solver resource parameters server-side and guard concurrency.
    3. Instantiate and run the CP-SAT engine off the event loop.
    """
    prefs = payload.college_settings.solver_preferences
    prefs.max_time_seconds = min(prefs.max_time_seconds, _SERVER_MAX_TIME_SECONDS)
    prefs.num_search_workers = min(prefs.num_search_workers, _SERVER_MAX_WORKERS)

    is_valid, errors = validate_input_payload(payload)
    if not is_valid:
        raise HTTPException(status_code=400, detail={"validation_errors": errors})

    try:
        _solve_semaphore.acquire_nowait()
    except anyio.WouldBlock:
        raise HTTPException(
            status_code=429,
            detail="Solver is currently busy. Please retry shortly.",
        )

    try:
        result = await anyio.to_thread.run_sync(_run_solver, payload)

        if result["status"] == "model_invalid":
            raise HTTPException(
                status_code=500,
                detail={
                    "error": "MODEL_INVALID",
                    "message": "Solver model could not be compiled.",
                    "solver_status": result.get("solver_status", "MODEL_INVALID"),
                    "progress_log": result.get("progress_log", []),
                },
            )

        if result["status"] == "timeout":
            raise HTTPException(
                status_code=504,
                detail={
                    "error": "TIMEOUT",
                    "message": result.get("message", "Solver timed out before finding a feasible schedule."),
                    "solver_status": result.get("solver_status", "TIMEOUT"),
                    "solve_time_seconds": result.get("solve_time_seconds"),
                    "diagnosis": result.get("diagnosis"),
                    "progress_log": result.get("progress_log", []),
                },
            )

        if result["status"] == "infeasible":
            # Preserve engine's full diagnosis including conflict_core and progress_log
            raise HTTPException(
                status_code=422,
                detail={
                    "error": "INFEASIBLE",
                    "message": (
                        "Generation failed: constraints are mathematically infeasible "
                        "even after ghost-room fallback."
                    ),
                    "solver_status": result.get("solver_status", "INFEASIBLE"),
                    "solve_time_seconds": result.get("solve_time_seconds"),
                    "diagnosis": result.get("diagnosis"),
                    "progress_log": result.get("progress_log", []),
                },
            )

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
def check_readiness(payload: GenerationPayload) -> Dict[str, Any]:
    """
    Predictive Pre-Flight check returning a consistent response shape:
    {ready, score, critical, warnings, total_issues}.
    """
    is_valid, errors = validate_input_payload(payload)
    if not is_valid:
        critical = [
            {
                "constraint": "Validation Error",
                "entity": "Payload",
                "message": err,
                "fix_hint": "Fix the reported data validation error before generating.",
                "tab_hint": "global",
            }
            for err in errors
        ]
        return {
            "ready": False,
            "score": 0,
            "critical": critical,
            "warnings": [],
            "total_issues": len(critical),
        }

    diagnosis = diagnose(payload)
    critical_issues = diagnosis.get("critical", [])
    warnings = diagnosis.get("warnings", [])
    all_issues = critical_issues + warnings

    score = max(0, 100 - (len(critical_issues) * 20) - (len(warnings) * 5))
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
def find_substitute(time_index: int, day: str, payload: GenerationPayload) -> Dict[str, Any]:
    """
    Intelligent Substitution Search.
    Validates query day/time, checks shift coverage, lunch break, blocked slots,
    active schedule clashes, and contractual load limits.
    """
    days, slots = canonical_days_and_slots(
        payload.college_settings.days_active,
        payload.college_settings.time_slots,
    )
    lunch_map = build_lunch_map(payload.college_settings.lunch_slot)

    target_pref = day_prefix_key(day)
    matched_day = next((d for d in days if day_prefix_key(d) == target_pref), None)
    if matched_day is None or time_index not in slots:
        return {
            "query": {"day": day, "time": time_index},
            "filtered_by_schedule": len(payload.active_schedule) > 0,
            "available_substitutes": [],
            "note": "Requested day or time slot is outside configured active schedule.",
        }

    daily_lunch = get_lunch_for_day(lunch_map, matched_day)
    if daily_lunch == time_index:
        return {
            "query": {"day": matched_day, "time": time_index},
            "filtered_by_schedule": len(payload.active_schedule) > 0,
            "available_substitutes": [],
            "note": "Requested slot is during the configured lunch break.",
        }

    busy_faculty_ids = set()
    busy_faculty_names = set()
    for slot in payload.active_schedule:
        slot_day_pref = day_prefix_key(slot.get("day", ""))
        slot_hour = _parse_slot_hour(slot.get("time_slot", slot.get("time")))
        if slot_day_pref == target_pref and slot_hour == time_index:
            if slot.get("faculty_id"):
                busy_faculty_ids.add(str(slot["faculty_id"]).strip().lower())
            if slot.get("faculty_name"):
                busy_faculty_names.add(str(slot["faculty_name"]).strip().lower())
            if slot.get("faculty"):
                busy_faculty_names.add(str(slot["faculty"]).strip().lower())

    available_subs: List[Dict[str, Any]] = []
    for f in payload.faculty:
        if time_index not in f.shift:
            continue
        if f.id.strip().lower() in busy_faculty_ids or f.name.strip().lower() in busy_faculty_names:
            continue
        blocked = faculty_blocked_set(f)
        blocked_prefs = {(day_prefix_key(bd), bt) for bd, bt in blocked}
        if (normalize_day(matched_day), time_index) in blocked or (target_pref, time_index) in blocked_prefs:
            continue

        total_load = sum(getattr(w, "hours", 0) for w in f.workload)
        if total_load >= f.max_load_hrs:
            continue

        status_label = "Available & On Shift" if (f.max_load_hrs - total_load) > 1 else "Available (Near Load Cap)"
        available_subs.append({
            "faculty_id": f.id,
            "name": f.name,
            "current_load": total_load,
            "remaining_load": f.max_load_hrs - total_load,
            "status": status_label,
        })

    available_subs.sort(key=lambda item: (item["current_load"], item["name"]))

    return {
        "query": {"day": matched_day, "time": time_index},
        "filtered_by_schedule": len(payload.active_schedule) > 0,
        "available_substitutes": available_subs,
    }
