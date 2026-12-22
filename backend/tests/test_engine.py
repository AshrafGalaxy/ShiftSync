"""
Phase 35 — Production Pytest Suite
Covers: ghost-room fallback, conflict refiner checks, workload divisibility guard, valid generation.
Run from /backend: pytest tests/ -v
"""
import sys, os
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

import pytest
from schemas.api_models import GenerationPayload, CollegeSettings, RoomsConfig, Room, FacultyConfig, WorkloadItem
from solver.engine import TimetableEngine, GHOST_ROOM_ID, GHOST_ROOM_DISPLAY
from solver.diagnostics import analyze as diagnose
from services.validator import validate_input_payload

# ─── Shared fixtures ──────────────────────────────────────────────────────────

DAYS  = ["Mon", "Tue", "Wed", "Thu", "Fri"]
SLOTS = [8, 9, 10, 11, 12, 14, 15, 16]
LUNCH = {"Mon": 13, "Tue": 13, "Wed": 13, "Thu": 13, "Fri": 13}

def _settings(**kwargs):
    base = dict(days_active=DAYS, time_slots=SLOTS, lunch_slot=LUNCH, custom_rules=[])
    base.update(kwargs)
    return CollegeSettings(**base)

def _room(id="R1", tags=None, capacity=60):
    return Room(id=id, type="Classroom", capacity=capacity, tags=tags or [])

def _faculty(id="F1", name="Test", shift=None, workload=None, max_load=20):
    return FacultyConfig(
        id=id, name=name,
        shift=shift or SLOTS,
        blocked_slots=[],
        max_load_hrs=max_load,
        max_continuous_hrs=3,
        workload=workload or [],
    )

def _workload(id="W1", subject="MATH", hours=2, consec=1, tags=None, is_online=False, targets=None):
    return WorkloadItem(
        id=id, type="Theory", subject=subject,
        target_groups=targets or ["DIV-A"],
        hours=hours, consecutive_hours=consec,
        required_tags=tags or [],
        is_online=is_online,
    )

def _payload(rooms, faculty):
    return GenerationPayload(
        college_settings=_settings(),
        rooms_config=RoomsConfig(rooms=rooms),
        faculty=faculty,
    )


# ─── Phase 33: Ghost Room Fallback ───────────────────────────────────────────

class TestGhostRoom:
    def test_ghost_room_injected_when_no_tag_match(self):
        """Workload needing 'Linux_Lab' but no room has it -> ghost room used."""
        w = _workload(tags=["Linux_Lab"], hours=2)
        f = _faculty(workload=[w])
        payload = _payload(rooms=[_room()], faculty=[f])
        engine = TimetableEngine(data=payload)
        rooms = engine._get_rooms_for_workload(w)
        assert rooms == [GHOST_ROOM_ID]

    def test_ghost_room_not_injected_when_tag_matches(self):
        """Workload needing 'Lab' and a room has 'Lab' -> no ghost room."""
        w = _workload(tags=["Lab"], hours=2)
        f = _faculty(workload=[w])
        payload = _payload(rooms=[_room(tags=["Lab"])], faculty=[f])
        engine = TimetableEngine(data=payload)
        rooms = engine._get_rooms_for_workload(w)
        assert GHOST_ROOM_ID not in rooms

    def test_online_workload_never_ghost(self):
        """Online workload should always go to ONLINE, not ghost room."""
        w = _workload(is_online=True, hours=2)
        f = _faculty(workload=[w])
        payload = _payload(rooms=[], faculty=[f])
        engine = TimetableEngine(data=payload)
        rooms = engine._get_rooms_for_workload(w)
        assert rooms == ["ONLINE"]

    def test_generation_succeeds_with_ghost(self):
        """Engine returns success_with_overflow, not infeasible, when ghost fires."""
        w = _workload(tags=["Linux_Lab"], hours=2, consec=1)
        f = _faculty(workload=[w], max_load=10)
        payload = _payload(rooms=[_room()], faculty=[f])
        result = TimetableEngine(data=payload).generate()
        assert result["status"] == "success_with_overflow"
        assert result["overflow_count"] > 0

    def test_overflow_slots_have_flag(self):
        """Every slot on the ghost room must carry needs_room_assignment=True."""
        w = _workload(tags=["Linux_Lab"], hours=2, consec=1)
        f = _faculty(workload=[w], max_load=10)
        payload = _payload(rooms=[_room()], faculty=[f])
        result = TimetableEngine(data=payload).generate()
        overflow_slots = [s for s in result["schedule"] if s.get("needs_room_assignment")]
        assert len(overflow_slots) == result["overflow_count"]

    def test_ghost_room_display_name(self):
        """Overflow slots must use the human-readable display name, not the sentinel."""
        w = _workload(tags=["Linux_Lab"], hours=2, consec=1)
        f = _faculty(workload=[w], max_load=10)
        payload = _payload(rooms=[_room()], faculty=[f])
        result = TimetableEngine(data=payload).generate()
        ghost_slots = [s for s in result["schedule"] if s.get("needs_room_assignment")]
        for s in ghost_slots:
            assert s["room"] == GHOST_ROOM_DISPLAY
            assert GHOST_ROOM_ID not in s["room"]

    def test_clean_generation_status_is_success(self):
        """When all workloads have matching rooms, status must be plain 'success'."""
        w = _workload(tags=[], hours=2, consec=1)
        f = _faculty(workload=[w], max_load=10)
        payload = _payload(rooms=[_room()], faculty=[f])
        result = TimetableEngine(data=payload).generate()
        assert result["status"] == "success"
        assert result["overflow_count"] == 0


# ─── Phase 24: Workload Divisibility Guard ────────────────────────────────────

class TestValidator:
    def test_indivisible_hours_blocked(self):
        """hours=3, consecutive_hours=2 is not divisible — validator must reject it."""
        w = _workload(hours=3, consec=2)
        f = _faculty(workload=[w])
        payload = _payload(rooms=[_room()], faculty=[f])
        valid, errors = validate_input_payload(payload)
        assert not valid
        assert any("divisible" in e.lower() for e in errors)

    def test_divisible_hours_pass(self):
        """hours=4, consecutive_hours=2 is valid — validator must allow it."""
        w = _workload(hours=4, consec=2)
        f = _faculty(workload=[w], max_load=10)
        payload = _payload(rooms=[_room()], faculty=[f])
        valid, errors = validate_input_payload(payload)
        assert valid, f"Expected valid but got errors: {errors}"


# ─── Phase 34: Conflict Refiner / Diagnostics ────────────────────────────────

class TestDiagnostics:
    def test_no_rooms_critical(self):
        """Zero rooms -> critical 'Room Configuration' issue."""
        f = _faculty(workload=[_workload()])
        payload = _payload(rooms=[], faculty=[f])
        report = diagnose(payload)
        constraints = [i["constraint"] for i in report["critical"]]
        assert "Room Configuration" in constraints

    def test_demand_exceeds_capacity_critical(self):
        """Single room, 8 slots/day -> max 40 hrs/week. Demand 50 hrs -> critical."""
        workloads = [_workload(id=f"W{i}", hours=10, consec=1, targets=[f"DIV-{i}"]) for i in range(5)]
        f = _faculty(workload=workloads, max_load=100)
        payload = _payload(rooms=[_room()], faculty=[f])
        report = diagnose(payload)
        constraints = [i["constraint"] for i in report["critical"]]
        assert "Workload Demand vs Capacity" in constraints

    def test_faculty_shift_too_short_critical(self):
        """Faculty shift = [8,9] = 2 hrs/day × 5 days = 10 hrs, but workload = 15 hrs -> critical."""
        w = _workload(hours=15, consec=1)
        f = _faculty(shift=[8, 9], workload=[w], max_load=20)
        payload = _payload(rooms=[_room()], faculty=[f])
        report = diagnose(payload)
        constraints = [i["constraint"] for i in report["critical"]]
        assert "Faculty Shift vs Workload" in constraints

    def test_tag_mismatch_is_warning(self):
        """No room satisfies tag -> warning (not critical; ghost room handles it)."""
        w = _workload(tags=["Quantum_Lab"])
        f = _faculty(workload=[w])
        payload = _payload(rooms=[_room()], faculty=[f])
        report = diagnose(payload)
        constraints = [i["constraint"] for i in report["warnings"]]
        assert "Room Tag Match" in constraints

    def test_healthy_payload_no_issues(self):
        """Well-formed small payload -> zero issues."""
        w = _workload(hours=2, consec=1)
        f = _faculty(workload=[w], max_load=10)
        payload = _payload(rooms=[_room()], faculty=[f])
        report = diagnose(payload)
        assert report["total_issues"] == 0


class TestValidatorGhostRoomFlow:
    def test_missing_room_tag_passes_validator(self):
        """Missing room tags should not 400 so Ghost Room overflow can run."""
        w = _workload(tags=["Dual_Screen"], hours=2, consec=1)
        f = _faculty(workload=[w], max_load=10)
        payload = _payload(rooms=[_room(tags=[])], faculty=[f])
        valid, errors = validate_input_payload(payload)
        assert valid, f"Expected valid payload for ghost-room fallback, got: {errors}"
        result = TimetableEngine(payload).generate()
        assert result["status"] == "success_with_overflow"


class TestSubstituteSearchAndStatus:
    def test_substitute_search_filters_busy_faculty(self):
        """Faculty already scheduled at (day, time) are excluded."""
        from fastapi.testclient import TestClient
        from main import app

        f1 = _faculty(id="F1", name="Prof Busy", shift=[8, 9, 10])
        f2 = _faculty(id="F2", name="Prof Free", shift=[8, 9, 10])
        payload = _payload(rooms=[_room()], faculty=[f1, f2]).model_dump()
        payload["active_schedule"] = [
            {"faculty_id": "F1", "faculty_name": "Prof Busy", "day": "Mon", "time_slot": 9}
        ]
        client = TestClient(app)
        res = client.post("/api/v1/substitute-search?day=Mon&time_index=9", json=payload)
        assert res.status_code == 200
        body = res.json()
        assert body["filtered_by_schedule"] is True
        ids = [s["faculty_id"] for s in body["available_substitutes"]]
        assert ids == ["F2"]

    def test_model_invalid_status_mapped(self, monkeypatch):
        """cp_model.MODEL_INVALID maps cleanly instead of falling through to TIMEOUT."""
        from ortools.sat.python import cp_model

        monkeypatch.setattr(cp_model.CpSolver, "Solve", lambda self, model: cp_model.MODEL_INVALID)
        f = _faculty(workload=[_workload(hours=1, consec=1)], max_load=10)
        payload = _payload(rooms=[_room()], faculty=[f])
        result = TimetableEngine(payload).generate()
        assert result["status"] == "model_invalid"
        assert result["solver_status"] == "MODEL_INVALID"


class TestRoomCapacity:
    def test_prunes_undersized_rooms(self):
        """Workload requiring 60 seats must skip 30-seat room."""
        w = _workload(id="W-CAP", hours=2, consec=1)
        w.min_room_capacity = 60
        f = _faculty(workload=[w], max_load=10)
        rooms = [_room(id="SMALL", capacity=30), _room(id="LARGE", capacity=60)]
        payload = _payload(rooms=rooms, faculty=[f])
        result = TimetableEngine(payload).generate()
        assert result["status"] == "success"
        assert all(s["room"] == "LARGE" for s in result["schedule"])

    def test_group_sizes_fallback_capacity(self):
        """Merged groups sum their configured group_sizes when min_room_capacity is unset."""
        w = _workload(id="W-MERGED", hours=1, consec=1, targets=["DIV-A", "DIV-B"])
        f = _faculty(workload=[w], max_load=10)
        rooms = [_room(id="R40", capacity=40), _room(id="R100", capacity=100)]
        payload = _payload(rooms=rooms, faculty=[f])
        payload.college_settings.group_sizes = {"DIV-A": 35, "DIV-B": 40}
        result = TimetableEngine(payload).generate()
        assert result["status"] == "success"
        assert all(s["room"] == "R100" for s in result["schedule"])

    def test_insufficient_capacity_uses_ghost_room(self):
        """When no physical room meets required capacity, fallback to Ghost Room overflow."""
        w = _workload(id="W-BIG", hours=1, consec=1)
        w.min_room_capacity = 120
        f = _faculty(workload=[w], max_load=10)
        payload = _payload(rooms=[_room(id="R50", capacity=50)], faculty=[f])
        result = TimetableEngine(payload).generate()
        assert result["status"] == "success_with_overflow"
        assert result["schedule"][0]["needs_room_assignment"] is True


class TestSoftObjectives:
    def test_prefer_afternoon_objective(self):
        """prefer_period='afternoon' with late_slot_penalty=0 places classes after lunch."""
        from schemas.api_models import SolverPreferences

        w = _workload(id="W-PM", hours=1, consec=1)
        f = _faculty(workload=[w], max_load=10)
        payload = _payload(rooms=[_room()], faculty=[f])
        payload.college_settings.solver_preferences = SolverPreferences(
            late_slot_penalty=0,
            prefer_period="afternoon",
            period_penalty=10,
        )
        result = TimetableEngine(payload).generate()
        assert result["status"] == "success"
        assert result["schedule"][0]["time_slot"] >= 14

    def test_idle_gap_penalty_compacts_day(self):
        """High idle_gap_penalty eliminates internal gaps on a single day."""
        from schemas.api_models import SolverPreferences

        w = _workload(id="W-GAP", hours=2, consec=1)
        f = _faculty(shift=[8, 9, 10, 11], workload=[w], max_load=10)
        payload = _payload(rooms=[_room()], faculty=[f])
        payload.college_settings.days_active = ["Mon"]
        payload.college_settings.time_slots = [8, 9, 10, 11]
        payload.college_settings.solver_preferences = SolverPreferences(
            late_slot_penalty=0,
            idle_gap_penalty=20,
        )
        result = TimetableEngine(payload).generate()
        assert result["status"] == "success"
        times = sorted(s["time_slot"] for s in result["schedule"])
        assert times[1] - times[0] == 1

    def test_balance_daily_load_spreads_across_days(self):
        """balance_daily_load_penalty spreads 3 classes across 3 distinct days."""
        from schemas.api_models import SolverPreferences

        w = _workload(id="W-BAL", hours=3, consec=1)
        f = _faculty(shift=[8, 9, 10, 11], workload=[w], max_load=10)
        payload = _payload(rooms=[_room()], faculty=[f])
        payload.college_settings.days_active = ["Mon", "Tue", "Wed"]
        payload.college_settings.time_slots = [8, 9, 10, 11]
        payload.college_settings.solver_preferences = SolverPreferences(
            late_slot_penalty=0,
            balance_daily_load_penalty=10,
        )
        result = TimetableEngine(payload).generate()
        assert result["status"] == "success"
        days_used = {s["day"] for s in result["schedule"]}
        assert len(days_used) == 3


class TestCustomRules:
    def test_restrict_time_blocks_hours(self):
        """RESTRICT_TIME blocks matching workloads from listed hours."""
        from schemas.api_models import CustomRule

        w = _workload(id="W-RT", subject="CS101", hours=2, consec=1)
        f = _faculty(shift=[8, 9, 10], workload=[w], max_load=10)
        rule = CustomRule(
            id="R-NO-MORNING",
            condition_field="subject",
            condition_operator="EQUALS",
            condition_value="CS101",
            action_type="RESTRICT_TIME",
            action_value=["08:00", "09:00"],
        )
        payload = _payload(rooms=[_room()], faculty=[f])
        payload.college_settings.days_active = ["Mon", "Tue"]
        payload.college_settings.time_slots = [8, 9, 10]
        payload.college_settings.custom_rules = [rule]
        result = TimetableEngine(payload).generate()
        assert result["status"] == "success"
        assert all(s["time_slot"] == 10 for s in result["schedule"])

    def test_force_room_assigns_requested_room(self):
        """FORCE_ROOM locks matching workloads to the specified room."""
        from schemas.api_models import CustomRule

        w = _workload(id="W-FR", subject="AI201", hours=2, consec=1)
        f = _faculty(workload=[w], max_load=10)
        rule = CustomRule(
            id="R-ROOM",
            condition_field="subject",
            condition_operator="CONTAINS",
            condition_value="AI20",
            action_type="FORCE_ROOM",
            action_value="R2",
        )
        payload = _payload(rooms=[_room(id="R1"), _room(id="R2")], faculty=[f])
        payload.college_settings.custom_rules = [rule]
        result = TimetableEngine(payload).generate()
        assert result["status"] == "success"
        assert all(s["room"] == "R2" for s in result["schedule"])

    def test_malformed_rule_does_not_crash(self):
        """Malformed custom rule payloads are ignored cleanly with warning log."""
        from schemas.api_models import CustomRule

        w = _workload(id="W-BAD", hours=1, consec=1)
        f = _faculty(workload=[w], max_load=10)
        bad_rule = CustomRule(
            id="R-BAD",
            condition_field="subject",
            condition_operator="EQUALS",
            condition_value="MATH",
            action_type="RESTRICT_TIME",
            action_value=["not-a-time"],
        )
        payload = _payload(rooms=[_room()], faculty=[f])
        payload.college_settings.custom_rules = [bad_rule]
        result = TimetableEngine(payload).generate()
        assert result["status"] == "success"


class TestSolverExecutionParams:
    def test_reproducible_with_seed_and_single_worker(self):
        """Identical random_seed with num_search_workers=1 yields identical schedule."""
        from schemas.api_models import SolverPreferences

        def run_once():
            w = _workload(id="W-SEED", hours=3, consec=1)
            f = _faculty(workload=[w], max_load=10)
            payload = _payload(rooms=[_room(id="R1"), _room(id="R2")], faculty=[f])
            payload.college_settings.solver_preferences = SolverPreferences(
                max_time_seconds=10.0,
                num_search_workers=1,
                random_seed=42,
            )
            res = TimetableEngine(payload).generate()
            assert res["status"] == "success"
            return sorted((s["day"], s["time_slot"], s["room"]) for s in res["schedule"])

        assert run_once() == run_once()

    def test_generate_endpoint_accepts_solver_prefs(self):
        """POST /api/v1/generate offloads solving cleanly and honors SolverPreferences."""
        from fastapi.testclient import TestClient
        from main import app
        from schemas.api_models import SolverPreferences

        w = _workload(id="W-API", hours=2, consec=1)
        f = _faculty(workload=[w], max_load=10)
        payload = _payload(rooms=[_room()], faculty=[f])
        payload.college_settings.solver_preferences = SolverPreferences(
            max_time_seconds=10.0,
            num_search_workers=1,
            random_seed=7,
        )
        client = TestClient(app)
        res = client.post("/api/v1/generate", json=payload.model_dump())
        assert res.status_code == 200
        assert res.json()["status"] == "success"


class TestInfeasibleCore:
    def test_infeasible_returns_conflict_core(self):
        """Overloaded faculty cap returns non-empty assumption-based conflict_core."""
        w = _workload(id="W-CORE", subject="OS", hours=4, consec=1)
        f = _faculty(id="F-CORE", name="Dr Core", workload=[w], max_load=2)
        payload = _payload(rooms=[_room()], faculty=[f])
        result = TimetableEngine(payload).generate()
        assert result["status"] == "infeasible"
        diagnosis = result["diagnosis"]
        assert "issues" in diagnosis
        assert "conflict_core" in diagnosis
        refs = [item["ref"] for item in diagnosis["conflict_core"]]
        assert "F-CORE" in refs
        assert any("W-CORE" in ref for ref in refs)
