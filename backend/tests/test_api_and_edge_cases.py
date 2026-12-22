"""Targeted API, auth, diagnostic, and solver-invariant tests."""

import copy
from typing import Any, List, Optional

from fastapi.testclient import TestClient
from ortools.sat.python import cp_model  # type: ignore
from pydantic import ValidationError
import pytest

from main import app
from schemas.api_models import (
    BlockedSlot,
    CollegeSettings,
    CustomRule,
    FacultyConfig,
    GenerationPayload,
    Room,
    RoomsConfig,
    WorkloadItem,
)
from solver.diagnostics import analyze as diagnose_payload
from solver.engine import TimetableEngine


def _room(
    room_id: str = "R1",
    room_type: str = "theory",
    capacity: int = 60,
    tags: Optional[List[str]] = None,
) -> Room:
    return Room(id=room_id, type=room_type, capacity=capacity, tags=tags or [])


def _workload(
    wid: str = "W1",
    wtype: str = "Theory",
    subject: str = "Math",
    targets: Optional[List[str]] = None,
    hours: int = 1,
    consec: int = 1,
    tags: Optional[List[str]] = None,
    is_online: bool = False,
    min_cap: Optional[int] = None,
) -> WorkloadItem:
    return WorkloadItem(
        id=wid,
        type=wtype,
        subject=subject,
        target_groups=targets or ["G1"],
        hours=hours,
        consecutive_hours=consec,
        required_tags=tags or [],
        is_online=is_online,
        min_room_capacity=min_cap,
    )


def _faculty(
    fid: str = "F1",
    name: str = "Dr. One",
    shift: Optional[List[int]] = None,
    max_load: int = 10,
    max_cont: int = 3,
    blocked: Optional[List[BlockedSlot]] = None,
    workload: Optional[List[WorkloadItem]] = None,
) -> FacultyConfig:
    return FacultyConfig(
        id=fid,
        name=name,
        shift=shift or [8, 9, 10, 11, 12, 14, 15],
        max_load_hrs=max_load,
        max_continuous_hrs=max_cont,
        blocked_slots=blocked or [],
        workload=workload or [],
    )


def _payload(
    rooms: Optional[List[Room]] = None,
    faculty: Optional[List[FacultyConfig]] = None,
    days: Optional[List[str]] = None,
    slots: Optional[List[int]] = None,
    lunch: Optional[dict[str, int]] = None,
    rules: Optional[List[CustomRule]] = None,
) -> GenerationPayload:
    active_days = days or ["Mon", "Tue"]
    return GenerationPayload(
        college_settings=CollegeSettings(
            days_active=active_days,
            time_slots=slots or [8, 9, 10, 11, 12, 14, 15],
            lunch_slot=lunch or {d: 13 for d in active_days},
            custom_rules=rules or [],
        ),
        rooms_config=RoomsConfig(rooms=rooms if rooms is not None else [_room()]),
        faculty=faculty if faculty is not None else [],
    )


class TestInternalAuth:
    def test_rejects_missing_and_wrong_bearer_token(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.setenv("INTERNAL_API_SECRET", "top-secret-token")
        monkeypatch.setenv("ENV", "production")
        client = TestClient(app)
        body = _payload(faculty=[_faculty(workload=[_workload()])]).model_dump()

        r_missing = client.post("/api/v1/readiness", json=body)
        assert r_missing.status_code == 401

        r_wrong = client.post(
            "/api/v1/readiness",
            json=body,
            headers={"Authorization": "Bearer wrong-token"},
        )
        assert r_wrong.status_code == 401

        r_ok = client.post(
            "/api/v1/readiness",
            json=body,
            headers={"Authorization": "Bearer top-secret-token"},
        )
        assert r_ok.status_code == 200

    def test_non_dev_missing_secret_returns_503(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.delenv("INTERNAL_API_SECRET", raising=False)
        monkeypatch.setenv("ENV", "production")
        client = TestClient(app)
        body = _payload(faculty=[_faculty()]).model_dump()
        res = client.post("/api/v1/readiness", json=body)
        assert res.status_code == 503


class TestReadinessEndpoint:
    def test_empty_faculty_no_zero_division(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.delenv("INTERNAL_API_SECRET", raising=False)
        monkeypatch.setenv("ENV", "dev")
        client = TestClient(app)
        res = client.post("/api/v1/readiness", json=_payload(faculty=[]).model_dump())
        assert res.status_code == 200
        body = res.json()
        assert set(body.keys()) == {"ready", "score", "critical", "warnings", "total_issues"}

    def test_validation_error_returns_uniform_schema(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.delenv("INTERNAL_API_SECRET", raising=False)
        monkeypatch.setenv("ENV", "dev")
        client = TestClient(app)
        bad_fac = _faculty(workload=[_workload(hours=3, consec=2)])
        res = client.post("/api/v1/readiness", json=_payload(faculty=[bad_fac]).model_dump())
        assert res.status_code == 200
        body = res.json()
        assert body["ready"] is False
        assert body["score"] == 0
        assert body["total_issues"] == len(body["critical"])
        assert body["total_issues"] >= 1


class TestGenerateEndpointErrors:
    def test_invalid_payload_returns_400(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.delenv("INTERNAL_API_SECRET", raising=False)
        monkeypatch.setenv("ENV", "dev")
        client = TestClient(app)
        bad_fac = _faculty(workload=[_workload(hours=3, consec=2)])
        res = client.post("/api/v1/generate", json=_payload(faculty=[bad_fac]).model_dump())
        assert res.status_code == 400
        assert "validation_errors" in res.json()["detail"]

    def test_infeasible_returns_422_with_core_and_logs(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.delenv("INTERNAL_API_SECRET", raising=False)
        monkeypatch.setenv("ENV", "dev")
        client = TestClient(app)
        w1 = _workload(wid="W1", targets=["G1"], hours=1, consec=1)
        w2 = _workload(wid="W2", targets=["G2"], hours=1, consec=1)
        f1 = _faculty(fid="F1", name="One", shift=[8, 9], workload=[w1])
        f2 = _faculty(fid="F2", name="Two", shift=[8, 9], workload=[w2])
        rules = [
            CustomRule(
                id="PIN-1",
                condition_field="workload_id",
                condition_operator="EQUALS",
                condition_value="W1",
                action_type="FORCE_PIN",
                action_value="R1|Mon|8",
            ),
            CustomRule(
                id="PIN-2",
                condition_field="workload_id",
                condition_operator="EQUALS",
                condition_value="W2",
                action_type="FORCE_PIN",
                action_value="R1|Mon|8",
            ),
        ]
        payload = _payload(
            days=["Mon"],
            slots=[8, 9],
            lunch={"Mon": 13},
            rooms=[_room("R1"), _room("R2")],
            faculty=[f1, f2],
            rules=rules,
        )
        res = client.post("/api/v1/generate", json=payload.model_dump())
        assert res.status_code == 422
        detail = res.json()["detail"]
        assert detail["error"] == "INFEASIBLE"
        assert isinstance(detail.get("diagnosis"), dict)
        assert isinstance(detail["diagnosis"].get("conflict_core"), list)
        assert isinstance(detail.get("progress_log"), list)

    def test_timeout_maps_to_504(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.delenv("INTERNAL_API_SECRET", raising=False)
        monkeypatch.setenv("ENV", "dev")
        monkeypatch.setattr(cp_model.CpSolver, "solve", lambda self, model: cp_model.UNKNOWN)
        client = TestClient(app)
        payload = _payload(faculty=[_faculty(workload=[_workload()])])
        res = client.post("/api/v1/generate", json=payload.model_dump())
        assert res.status_code == 504
        assert res.json()["detail"]["error"] == "TIMEOUT"

    def test_unhandled_error_returns_generic_500(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.delenv("INTERNAL_API_SECRET", raising=False)
        monkeypatch.setenv("ENV", "dev")

        def _boom(self: Any) -> dict[str, Any]:
            raise RuntimeError("sensitive internal detail")

        monkeypatch.setattr(TimetableEngine, "generate", _boom)
        client = TestClient(app)
        payload = _payload(faculty=[_faculty(workload=[_workload()])])
        res = client.post("/api/v1/generate", json=payload.model_dump())
        assert res.status_code == 500
        text = res.text
        assert "sensitive internal detail" not in text
        assert res.json()["detail"]["error"] == "INTERNAL_ERROR"


class TestSubstituteSearchEdgeCases:
    def test_excludes_blocked_and_at_cap_faculty(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.delenv("INTERNAL_API_SECRET", raising=False)
        monkeypatch.setenv("ENV", "dev")
        client = TestClient(app)

        f_blocked = _faculty(
            fid="F-BLK",
            name="Blocked",
            shift=[8, 9],
            blocked=[BlockedSlot(day="Mon", time=9)],
        )
        f_full = _faculty(
            fid="F-FULL",
            name="AtCap",
            shift=[8, 9],
            max_load=2,
            workload=[_workload(wid="W-FULL", hours=2, consec=1)],
        )
        f_free = _faculty(fid="F-FREE", name="Free", shift=[8, 9], max_load=5)
        payload = _payload(days=["Mon"], slots=[8, 9], lunch={"Mon": 13}, faculty=[f_blocked, f_full, f_free])

        res = client.post("/api/v1/substitute-search?day=Mon&time_index=9", json=payload.model_dump())
        assert res.status_code == 200
        ids = [item["faculty_id"] for item in res.json()["available_substitutes"]]
        assert ids == ["F-FREE"]

    def test_lunch_and_inactive_day_return_empty_with_note(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.delenv("INTERNAL_API_SECRET", raising=False)
        monkeypatch.setenv("ENV", "dev")
        client = TestClient(app)
        payload = _payload(days=["Mon"], slots=[8, 12, 13], lunch={"Mon": 12}, faculty=[_faculty(shift=[8, 12, 13])])

        r_lunch = client.post("/api/v1/substitute-search?day=Mon&time_index=12", json=payload.model_dump())
        assert r_lunch.status_code == 200
        assert r_lunch.json()["available_substitutes"] == []
        assert "lunch" in r_lunch.json().get("note", "").lower()

        r_inactive = client.post("/api/v1/substitute-search?day=Sun&time_index=8", json=payload.model_dump())
        assert r_inactive.status_code == 200
        assert r_inactive.json()["available_substitutes"] == []
        assert r_inactive.json().get("note")


class TestEngineInvariantsAndIsolation:
    def test_room_cache_isolated_across_faculty_same_workload_id(self) -> None:
        w1 = _workload(wid="SHARED-W", tags=["LAB_A"])
        w2 = _workload(wid="SHARED-W", tags=["LAB_B"])
        f1 = _faculty(fid="F1", name="One", workload=[w1])
        f2 = _faculty(fid="F2", name="Two", workload=[w2])
        rooms = [_room("RA", tags=["LAB_A"]), _room("RB", tags=["LAB_B"])]
        result = TimetableEngine(_payload(rooms=rooms, faculty=[f1, f2])).generate()
        assert result["status"] == "success"
        by_fac = {s["faculty_id"]: s["room"] for s in result["schedule"]}
        assert by_fac == {"F1": "RA", "F2": "RB"}

    def test_repeated_generate_is_idempotent(self) -> None:
        payload = _payload(faculty=[_faculty(workload=[_workload(hours=2, consec=1)])])
        engine = TimetableEngine(payload)
        first = engine.generate()
        second = engine.generate()
        assert first["status"] == second["status"] == "success"
        assert len(first["schedule"]) == len(second["schedule"]) == 2

    def test_engine_does_not_mutate_input_payload(self) -> None:
        payload = _payload(
            rooms=[_room("R1", tags=[])],
            faculty=[_faculty(workload=[_workload(tags=["MissingTag"])])],
        )
        before = copy.deepcopy(payload.model_dump())
        TimetableEngine(payload).generate()
        assert payload.model_dump() == before

    def test_force_room_missing_room_emits_diagnostic(self) -> None:
        rule = CustomRule(
            id="R-GHOST",
            condition_field="subject",
            condition_operator="EQUALS",
            condition_value="Math",
            action_type="FORCE_ROOM",
            action_value="NO_SUCH_ROOM",
        )
        payload = _payload(faculty=[_faculty(workload=[_workload(subject="Math")])], rules=[rule])
        diag = diagnose_payload(payload)
        messages = " ".join(i.get("message", "") for i in diag.get("critical", []) + diag.get("warnings", []))
        assert "NO_SUCH_ROOM" in messages

    def test_hc7_boundary_matching_does_not_false_clash(self) -> None:
        w1 = _workload(wid="W1", targets=["SY-CS-A"], hours=1, consec=1)
        w2 = _workload(wid="W2", targets=["SY-CS-AB"], hours=1, consec=1)
        f1 = _faculty(fid="F1", name="One", shift=[8], workload=[w1])
        f2 = _faculty(fid="F2", name="Two", shift=[8], workload=[w2])
        payload = _payload(
            days=["Mon"],
            slots=[8],
            lunch={"Mon": 13},
            rooms=[_room("R1"), _room("R2")],
            faculty=[f1, f2],
        )
        result = TimetableEngine(payload).generate()
        assert result["status"] == "success"
        assert len(result["schedule"]) == 2

    def test_hc7_parent_child_prevents_overlap(self) -> None:
        w1 = _workload(wid="W1", targets=["SY-CS-A"], hours=1, consec=1)
        w2 = _workload(wid="W2", targets=["SY-CS-A-B1"], hours=1, consec=1)
        f1 = _faculty(fid="F1", name="One", shift=[8], workload=[w1])
        f2 = _faculty(fid="F2", name="Two", shift=[8], workload=[w2])
        payload = _payload(
            days=["Mon"],
            slots=[8],
            lunch={"Mon": 13},
            rooms=[_room("R1"), _room("R2")],
            faculty=[f1, f2],
        )
        result = TimetableEngine(payload).generate()
        assert result["status"] == "infeasible"

    def test_force_pin_locks_day_and_hour(self) -> None:
        rule = CustomRule(
            id="R-PIN",
            condition_field="workload_id",
            condition_operator="EQUALS",
            condition_value="W1",
            action_type="FORCE_PIN",
            action_value="R1|Tue|10",
        )
        payload = _payload(
            days=["Mon", "Tue"],
            slots=[8, 9, 10],
            faculty=[_faculty(shift=[8, 9, 10], workload=[_workload(wid="W1", hours=1, consec=1)])],
            rules=[rule],
        )
        result = TimetableEngine(payload).generate()
        assert result["status"] == "success"
        assert result["schedule"][0]["room"] == "R1"
        assert result["schedule"][0]["day"] == "Tue"
        assert result["schedule"][0]["time_slot"] == 10

    def test_schema_rejects_duplicate_days_rooms_and_nonpositive_consec(self) -> None:
        with pytest.raises(ValidationError):
            CollegeSettings(days_active=["Mon", "Monday"], time_slots=[8], lunch_slot={"Mon": 13})
        with pytest.raises(ValidationError):
            RoomsConfig(rooms=[_room("R1"), _room("R1")])
        with pytest.raises(ValidationError):
            _workload(hours=2, consec=0)
