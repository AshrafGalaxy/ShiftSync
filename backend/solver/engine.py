import sys
import os
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

from ortools.sat.python import cp_model  # type: ignore
from schemas.api_models import GenerationPayload  # type: ignore
from typing import Dict, Any, List
from collections import defaultdict
import time
import math

GHOST_ROOM_ID = "__GHOST_ROOM__"
GHOST_ROOM_DISPLAY = "TBD (Overflow)"


class TimetableEngine:
    def __init__(self, data: GenerationPayload):
        self.data = data
        self.model = cp_model.CpModel()
        self.variables: Dict[tuple, Any] = {}
        self.schedule: List[Dict[str, Any]] = []
        self.overflow_count: int = 0
        self.progress_log: List[str] = []

        self.days: List[str] = data.college_settings.days_active
        self.slots: List[int] = data.college_settings.time_slots
        self.slot_set = set(self.slots)

        # ── Auto-heal impossible workload constraints ─────────────────────────
        for f in self.data.faculty:
            for w in f.workload:
                if w.consecutive_hours > w.hours:
                    self._log(f"[AUTO-FIX] {f.name}: '{w.subject}' consecutive_hours capped from {w.consecutive_hours} to {w.hours}")
                    w.consecutive_hours = w.hours
                if w.consecutive_hours > 0 and w.hours % w.consecutive_hours != 0:
                    fixed = w.consecutive_hours * math.ceil(w.hours / w.consecutive_hours)
                    self._log(f"[AUTO-FIX] {f.name}: '{w.subject}' hours rounded {w.hours}->{fixed} to be divisible by consecutive={w.consecutive_hours}")
                    w.hours = fixed

        self.faculty_map: Dict[str, Any] = {f.id: f for f in data.faculty}
        self.rooms_map: Dict[str, Any] = {r.id: r for r in data.rooms_config.rooms}

        # Pre-compute eligible rooms per workload (cache to avoid recomputing in loops)
        self._room_cache: Dict[str, List[str]] = {}
        self._faculty_slot_vars: Dict[tuple, List] = {}

        self._log_init()

    def _log(self, msg: str):
        print(msg, flush=True)
        self.progress_log.append(msg)

    def _log_init(self):
        self._log("=" * 55)
        self._log("  ShiftSync CP-SAT Engine v2 - Initializing")
        self._log("=" * 55)
        self._log(f"  Days: {self.days}  ({len(self.days)} working days)")
        self._log(f"  Slots per day: {len(self.slots)}")
        self._log(f"  Physical rooms: {len(self.rooms_map)}")
        self._log(f"  Faculty: {len(self.data.faculty)}")
        total_events = sum(
            w.hours // max(w.consecutive_hours, 1)
            for f in self.data.faculty for w in f.workload
        )
        self._log(f"  Total events to schedule: {total_events}")
        self._log("=" * 55)

    def _required_capacity(self, w) -> int:
        explicit = getattr(w, "min_room_capacity", None)
        if explicit is not None:
            return int(explicit)
        group_sizes = getattr(self.data.college_settings, "group_sizes", None) or {}
        return sum(max(0, int(group_sizes.get(tg, 0))) for tg in getattr(w, "target_groups", []))

    def _get_rooms_for_workload(self, w) -> List[str]:
        """Cached room resolution."""
        cache_key = w.id
        if cache_key in self._room_cache:
            return self._room_cache[cache_key]

        if getattr(w, "is_online", False):
            result = ["ONLINE"]
        else:
            required_cap = self._required_capacity(w)
            valid = [
                r.id for r in self.data.rooms_config.rooms
                if r.id.upper() != "ONLINE"
                and all(tag in r.tags for tag in getattr(w, "required_tags", []))
                and (required_cap <= 0 or r.capacity >= required_cap)
            ]
            result = valid if valid else [GHOST_ROOM_ID]

        self._room_cache[cache_key] = result
        return result

    def _create_variables(self):
        self._log("\n[STEP 1/4] Creating decision variables...")
        count = 0
        for f in self.data.faculty:
            for w in f.workload:
                valid_rooms = self._get_rooms_for_workload(w)
                for r in valid_rooms:
                    for d in self.days:
                        for s in self.slots:
                            # Only create variable if the block fits within the slot list
                            block_fits = all((s + offset) in self.slot_set for offset in range(w.consecutive_hours))
                            if block_fits:
                                key = (f.id, w.id, r, d, s)
                                self.variables[key] = self.model.NewBoolVar(f"V_{count}")
                                count += 1
        self._log(f"  Created {count} variables.")

    def _apply_hard_constraints(self):
        lunch_map = self.data.college_settings.lunch_slot
        self._log("\n[STEP 2/4] Applying hard constraints...")

        # Pre-build efficient lookup structures
        # For each (f_id, r, d, s) -> list of vars that are active at that slot
        room_slot_vars: Dict[tuple, List] = defaultdict(list)    # (r, d, s) -> vars
        faculty_slot_vars: Dict[tuple, List] = defaultdict(list) # (f_id, d, s) -> vars
        group_slot_vars: Dict[tuple, List] = defaultdict(list)   # (tg, d, s) -> vars

        for (f_id, w_id, r, d, s), var in self.variables.items():
            f = self.faculty_map[f_id]
            w = next(item for item in f.workload if item.id == w_id)
            blocked_set = {(b.day, b.time) for b in f.blocked_slots}
            daily_lunch = lunch_map.get(d)

            # HC-1: Shift, lunch, blocked slot validation per offset
            is_valid = True
            for offset in range(w.consecutive_hours):
                t = s + offset
                if t == daily_lunch or t not in f.shift or (d, t) in blocked_set:
                    is_valid = False
                    break
            if not is_valid:
                self.model.Add(var == 0)
                continue  # Don't add to overlap indexes

            # Register this var in overlap indexes (for all offsets it occupies)
            for offset in range(w.consecutive_hours):
                t = s + offset
                if r not in ("ONLINE", GHOST_ROOM_ID):
                    room_slot_vars[(r, d, t)].append(var)
                faculty_slot_vars[(f_id, d, t)].append(var)
                for tg in w.target_groups:
                    group_slot_vars[(tg, d, t)].append(var)

        self._log("  [HC-1] Shift/lunch/blocked constraints applied.")

        # HC-2: Workload fulfillment
        self._log("  [HC-2] Workload fulfillment...")
        for f in self.data.faculty:
            for w in f.workload:
                valid_rooms = self._get_rooms_for_workload(w)
                work_vars = [
                    self.variables[(f.id, w.id, r, d, s)]
                    for r in valid_rooms
                    for d in self.days
                    for s in self.slots
                    if (f.id, w.id, r, d, s) in self.variables
                ]
                if work_vars:
                    events_needed = w.hours // max(w.consecutive_hours, 1)
                    self.model.Add(sum(work_vars) == events_needed)

        # HC-3: Faculty load cap
        self._log("  [HC-3] Faculty load caps...")
        for f in self.data.faculty:
            load_vars = [
                self.variables[(f.id, w.id, r, d, s)] * w.consecutive_hours
                for w in f.workload
                for r in self._get_rooms_for_workload(w)
                for d in self.days
                for s in self.slots
                if (f.id, w.id, r, d, s) in self.variables
            ]
            if load_vars:
                self.model.Add(sum(load_vars) <= f.max_load_hrs)

        # HC-4: Room no-double-booking (using pre-built index)
        self._log("  [HC-4] Room double-booking prevention...")
        for key, vars_list in room_slot_vars.items():
            if len(vars_list) > 1:
                self.model.Add(sum(vars_list) <= 1)

        # HC-5: Faculty no-double-booking
        self._log("  [HC-5] Faculty double-booking prevention...")
        for key, vars_list in faculty_slot_vars.items():
            if len(vars_list) > 1:
                self.model.Add(sum(vars_list) <= 1)

        # HC-6: Student group no-overlap
        self._log("  [HC-6] Student group conflict prevention...")
        for key, vars_list in group_slot_vars.items():
            if len(vars_list) > 1:
                self.model.Add(sum(vars_list) <= 1)

        # HC-7: Parent-child subgroup guard (Theory parent vs Lab child can't overlap)
        self._log("  [HC-7] Parent-child subgroup guard...")
        all_targets = set(tg for f in self.data.faculty for w in f.workload for tg in w.target_groups)
        for parent_t in all_targets:
            children = [c for c in all_targets if parent_t in c and c != parent_t]
            if not children:
                continue
            # Check parent has any Theory session
            parent_has_theory = any(
                parent_t in w.target_groups and w.type == "Theory"
                for f in self.data.faculty for w in f.workload
            )
            if not parent_has_theory:
                continue
            for d in self.days:
                for s in self.slots:
                    parent_vars = group_slot_vars.get((parent_t, d, s), [])
                    if not parent_vars:
                        continue
                    for child_t in children:
                        child_vars = group_slot_vars.get((child_t, d, s), [])
                        if child_vars:
                            self.model.Add(sum(parent_vars) + sum(child_vars) <= 1)

        # HC-8: Fatigue limit
        self._log("  [HC-8] Faculty fatigue limit...")
        for f in self.data.faculty:
            fatigue_limit = getattr(f, "max_continuous_hrs", 3)
            window_size = int(fatigue_limit) + 1
            for d in self.days:
                active_at = {s: faculty_slot_vars.get((f.id, d, s), []) for s in self.slots}
                for i in range(len(self.slots) - window_size + 1):
                    window = self.slots[i: i + window_size]
                    wvars = [v for s in window for v in active_at.get(s, [])]
                    if wvars:
                        self.model.Add(sum(wvars) <= fatigue_limit)

        # HC-9: Custom rules (FORCE_PIN, RESTRICT_TIME, FORCE_ROOM)
        for rule in getattr(self.data.college_settings, "custom_rules", []):
            action_type = str(getattr(rule, "action_type", "")).upper()
            action_val = getattr(rule, "action_value", None)
            if action_type == "FORCE_PIN":
                w_id_target = getattr(rule, "condition_value", "")
                try:
                    r_t, d_t, s_t = str(action_val or "||").split("|")
                    s_int = int(s_t)
                    pin_vars = [v for (fi, wi, r, d, s), v in self.variables.items()
                                if w_id_target in wi and r == r_t and d == d_t and s == s_int]
                    if pin_vars:
                        self.model.Add(sum(pin_vars) == 1)
                except ValueError:
                    self._log(f"  [WARN] Ignoring malformed FORCE_PIN rule: {getattr(rule, 'id', '?')}")
            elif action_type == "RESTRICT_TIME":
                restricted = self._parse_restricted_slots(action_val)
                if not restricted:
                    self._log(f"  [WARN] Ignoring malformed RESTRICT_TIME rule: {getattr(rule, 'id', '?')}")
                    continue
                for (fi, wi, r, d, s), v in self.variables.items():
                    f = self.faculty_map[fi]
                    w = next((item for item in f.workload if item.id == wi), None)
                    if not w or not self._rule_matches_workload(rule, fi, w):
                        continue
                    for offset in range(w.consecutive_hours):
                        t = s + offset
                        if (None, t) in restricted or (d.lower(), t) in restricted:
                            self.model.Add(v == 0)
                            break
            elif action_type == "FORCE_ROOM":
                target_room = str(action_val or "").strip()
                if not target_room:
                    self._log(f"  [WARN] Ignoring malformed FORCE_ROOM rule: {getattr(rule, 'id', '?')}")
                    continue
                for (fi, wi, r, d, s), v in self.variables.items():
                    f = self.faculty_map[fi]
                    w = next((item for item in f.workload if item.id == wi), None)
                    if not w or not self._rule_matches_workload(rule, fi, w):
                        continue
                    if r != target_room:
                        self.model.Add(v == 0)

        self._faculty_slot_vars = faculty_slot_vars
        self._log("  All hard constraints applied.")

    @staticmethod
    def _rule_matches_workload(rule, faculty_id: str, workload) -> bool:
        field = str(getattr(rule, "condition_field", "")).strip().lower()
        op = str(getattr(rule, "condition_operator", "EQUALS")).strip().upper()
        needle = str(getattr(rule, "condition_value", "")).strip().lower()
        if not needle:
            return False

        if field == "subject":
            values = [str(workload.subject).lower()]
        elif field == "faculty_id":
            values = [str(faculty_id).lower()]
        elif field in ("target_group", "target_groups"):
            values = [str(tg).lower() for tg in workload.target_groups]
        elif field == "workload_id":
            values = [str(workload.id).lower()]
        elif field == "type":
            values = [str(workload.type).lower()]
        else:
            return False

        if op == "CONTAINS":
            return any(needle in val for val in values)
        return any(val == needle for val in values)

    @staticmethod
    def _parse_restricted_slots(action_value: Any) -> set:
        restricted = set()
        items = action_value if isinstance(action_value, list) else [action_value]
        for item in items:
            if item is None:
                continue
            if isinstance(item, int):
                restricted.add((None, item))
            elif isinstance(item, dict):
                try:
                    t = int(str(item["time"]).split(":")[0])
                    day = str(item["day"]).strip().lower() if item.get("day") else None
                    restricted.add((day, t))
                except (KeyError, ValueError):
                    continue
            elif isinstance(item, str):
                raw = item.strip()
                if "|" in raw:
                    parts = raw.split("|", 1)
                    try:
                        restricted.add((parts[0].strip().lower(), int(parts[1].split(":")[0])))
                    except ValueError:
                        continue
                else:
                    try:
                        restricted.add((None, int(raw.split(":")[0])))
                    except ValueError:
                        continue
        return restricted

    def _apply_objective(self):
        self._log("\n[STEP 3/4] Building soft objective...")
        prefs = self.data.college_settings.solver_preferences
        lunch_map = self.data.college_settings.lunch_slot
        late_slots = set(self.slots[len(self.slots) * 3 // 4:])
        mid_slot = self.slots[len(self.slots) // 2] if self.slots else 12
        penalties = []

        for (f_id, w_id, r, d, s), var in self.variables.items():
            if r == GHOST_ROOM_ID:
                if prefs.ghost_room_penalty > 0:
                    penalties.append(var * prefs.ghost_room_penalty)
                continue
            if prefs.late_slot_penalty > 0 and s in late_slots:
                penalties.append(var * prefs.late_slot_penalty)
            if prefs.prefer_period and prefs.period_penalty > 0:
                cutoff = lunch_map.get(d, mid_slot)
                if prefs.prefer_period == "morning" and s >= cutoff:
                    penalties.append(var * prefs.period_penalty)
                elif prefs.prefer_period == "afternoon" and s < cutoff:
                    penalties.append(var * prefs.period_penalty)

        # Optional linear idle-gap compactness penalty per faculty per day
        if prefs.idle_gap_penalty > 0:
            for f in self.data.faculty:
                for d in self.days:
                    daily_lunch = lunch_map.get(d)
                    active_slots = [s for s in self.slots if s != daily_lunch]
                    n = len(active_slots)
                    if n < 3:
                        continue
                    busy = []
                    for s in active_slots:
                        svars = self._faculty_slot_vars.get((f.id, d, s), [])
                        b = self.model.NewBoolVar(f"busy_{f.id}_{d}_{s}")
                        if svars:
                            self.model.Add(b == sum(svars))
                        else:
                            self.model.Add(b == 0)
                        busy.append(b)
                    # prefix_any[i]: any class at or before index i
                    prefix_any = [self.model.NewBoolVar(f"pre_{f.id}_{d}_{i}") for i in range(n)]
                    self.model.Add(prefix_any[0] == busy[0])
                    for i in range(1, n):
                        self.model.AddMaxEquality(prefix_any[i], [prefix_any[i - 1], busy[i]])
                    # suffix_any[i]: any class at or after index i
                    suffix_any = [self.model.NewBoolVar(f"suf_{f.id}_{d}_{i}") for i in range(n)]
                    self.model.Add(suffix_any[n - 1] == busy[n - 1])
                    for i in range(n - 2, -1, -1):
                        self.model.AddMaxEquality(suffix_any[i], [suffix_any[i + 1], busy[i]])
                    for i in range(1, n - 1):
                        gap = self.model.NewBoolVar(f"gap_{f.id}_{d}_{i}")
                        self.model.Add(gap >= prefix_any[i - 1] + suffix_any[i + 1] - busy[i] - 1)
                        penalties.append(gap * prefs.idle_gap_penalty)

        # Optional daily load-balance penalty (minimize peak teaching hours/day per faculty)
        if prefs.balance_daily_load_penalty > 0 and self.days:
            max_possible_day = len(self.slots)
            for f in self.data.faculty:
                if not f.workload:
                    continue
                peak = self.model.NewIntVar(0, max_possible_day, f"peak_{f.id}")
                for d in self.days:
                    dvars = [
                        v for s in self.slots
                        for v in self._faculty_slot_vars.get((f.id, d, s), [])
                    ]
                    if dvars:
                        self.model.Add(peak >= sum(dvars))
                penalties.append(peak * prefs.balance_daily_load_penalty)

        if penalties:
            self.model.Minimize(sum(penalties))
        self._log(f"  {len(penalties)} soft penalty terms.")

    def _compute_score(self, solver) -> int:
        late_slots = set(self.slots[len(self.slots) * 3 // 4:])
        ghost = sum(1 for (_, _, r, _, _), v in self.variables.items() if r == GHOST_ROOM_ID and solver.Value(v) == 1)
        late = sum(1 for (_, _, r, _, s), v in self.variables.items() if r != GHOST_ROOM_ID and s in late_slots and solver.Value(v) == 1)
        return max(0, min(100, 100 - ghost * 5 - late * 1 - self.overflow_count * 3))

    def generate(self) -> Dict[str, Any]:
        t0 = time.time()
        self._create_variables()
        self._apply_hard_constraints()
        self._apply_objective()

        prefs = self.data.college_settings.solver_preferences
        seed_note = f", seed={prefs.random_seed}" if prefs.random_seed is not None else ""
        self._log(
            f"\n[STEP 4/4] Running CP-SAT solver ({prefs.max_time_seconds:g}s limit, "
            f"{prefs.num_search_workers} workers{seed_note})..."
        )
        solver = cp_model.CpSolver()
        solver.parameters.max_time_in_seconds = float(prefs.max_time_seconds)
        solver.parameters.num_search_workers = int(prefs.num_search_workers)
        if prefs.random_seed is not None:
            solver.parameters.random_seed = int(prefs.random_seed)
        status = solver.Solve(self.model)
        elapsed = round(time.time() - t0, 2)

        STATUS_MAP = {
            cp_model.OPTIMAL: "OPTIMAL",
            cp_model.FEASIBLE: "FEASIBLE",
            cp_model.INFEASIBLE: "INFEASIBLE",
            cp_model.MODEL_INVALID: "MODEL_INVALID",
            cp_model.UNKNOWN: "TIMEOUT",
        }
        status_name = STATUS_MAP.get(status, str(status))
        self._log(f"  Solver done in {elapsed}s -> {status_name}")

        if status in (cp_model.OPTIMAL, cp_model.FEASIBLE):
            for (f_id, w_id, r, d, s), var in self.variables.items():
                if solver.Value(var) == 1:
                    faculty = self.faculty_map[f_id]
                    workload = next((w for w in faculty.workload if w.id == w_id), None)
                    if not workload:
                        continue
                    is_overflow = (r == GHOST_ROOM_ID)
                    if is_overflow:
                        self.overflow_count += workload.consecutive_hours
                    for offset in range(workload.consecutive_hours):
                        self.schedule.append({
                            "workload_id": w_id,
                            "faculty_id": f_id,
                            "faculty_name": faculty.name,
                            "subject": workload.subject,
                            "targets": workload.target_groups,
                            "type": workload.type,
                            "room": GHOST_ROOM_DISPLAY if is_overflow else r,
                            "day": d,
                            "time_slot": s + offset,
                            "needs_room_assignment": is_overflow,
                        })

            score = self._compute_score(solver)
            result_status = "success_with_overflow" if self.overflow_count > 0 else "success"
            msg = f"{'Optimal' if status == cp_model.OPTIMAL else 'Feasible'} timetable in {elapsed}s."
            if self.overflow_count > 0:
                msg += f" {self.overflow_count} slot(s) need manual room assignment."

            self._log(f"  Classes: {len(self.schedule)} | Score: {score}/100 | Overflow: {self.overflow_count}")
            self._log("=" * 55)

            return {
                "status": result_status,
                "message": msg,
                "total_classes": len(self.schedule),
                "overflow_count": self.overflow_count,
                "optimality_score": score,
                "solver_status": status_name,
                "solve_time_seconds": elapsed,
                "progress_log": self.progress_log,
                "schedule": self.schedule,
            }
        elif status == cp_model.MODEL_INVALID:
            self._log("  ERROR: CP-SAT model is invalid.")
            self._log("=" * 55)
            return {
                "status": "model_invalid",
                "message": "Solver model is invalid. Check payload constraints and field types.",
                "solver_status": status_name,
                "solve_time_seconds": elapsed,
                "overflow_count": 0,
                "optimality_score": 0,
                "progress_log": self.progress_log,
                "schedule": [],
            }
        else:
            diagnosis = self._diagnose()
            if status == cp_model.INFEASIBLE:
                conflict_core = self._extract_infeasible_core()
                diagnosis["conflict_core"] = conflict_core
            self._log("=" * 55)
            return {
                "status": "infeasible",
                "message": f"No solution found after {elapsed}s. See diagnosis.",
                "solver_status": status_name,
                "solve_time_seconds": elapsed,
                "overflow_count": 0,
                "optimality_score": 0,
                "progress_log": self.progress_log,
                "diagnosis": diagnosis,
                "schedule": [],
            }

    def _diagnose(self) -> Dict[str, Any]:
        issues = []
        lunch_map = self.data.college_settings.lunch_slot
        lunch_deductions = sum(1 for d in self.days if lunch_map.get(d) in self.slot_set)
        usable = len(self.days) * len(self.slots) - lunch_deductions
        group_demand: Dict[str, int] = defaultdict(int)

        for f in self.data.faculty:
            demand = sum(w.hours for w in f.workload)
            avail = len(f.shift) * len(self.days) - len(f.blocked_slots) - lunch_deductions
            if demand > f.max_load_hrs:
                issues.append({"type": "FACULTY_OVERLOADED",
                    "message": f"{f.name}: {demand}h demand > {f.max_load_hrs}h max_load",
                    "fix": f"Increase max_load_hrs to {demand} or reduce workloads."})
            if demand > avail:
                issues.append({"type": "FACULTY_NO_TIME",
                    "message": f"{f.name}: {demand}h demand > {avail}h available shift slots",
                    "fix": "Extend shift hours or remove blocked slots."})
            for w in f.workload:
                for tg in w.target_groups:
                    group_demand[tg] += w.hours

        for tg, hrs in group_demand.items():
            if hrs > usable:
                issues.append({"type": "GROUP_OVERLOADED",
                    "message": f"Group '{tg}': {hrs}h assigned, only {usable} usable slots/week",
                    "fix": "Split group or reduce classes."})

        phys_rooms = [r for r in self.data.rooms_config.rooms if r.id.upper() not in ("ONLINE", GHOST_ROOM_ID)]
        total_cap = len(phys_rooms) * usable
        total_demand = sum(w.hours for f in self.data.faculty for w in f.workload if not w.is_online)
        if total_demand > total_cap:
            issues.append({"type": "ROOM_CAPACITY",
                "message": f"Demand {total_demand}h > room capacity {total_cap}h ({len(phys_rooms)} rooms)",
                "fix": "Add rooms, extend hours, or move classes online."})

        if not issues:
            issues.append({"type": "CONSTRAINT_CONFLICT",
                "message": "Constraints are too tight — no valid schedule exists.",
                "fix": "Reduce consecutive_hours, add rooms/slots, or split groups."})

        self._log(f"  Diagnosis: {len(issues)} issue(s) found")
        for issue in issues:
            self._log(f"    [{issue['type']}] {issue['message']}")

        return {"issues": issues, "total_issues": len(issues)}

    def _extract_infeasible_core(self) -> List[Dict[str, str]]:
        """Extract a sufficient assumption core when the model is INFEASIBLE."""
        try:
            core_model = cp_model.CpModel()
            vars_map: Dict[tuple, Any] = {}
            count = 0
            for f in self.data.faculty:
                for w in f.workload:
                    for r in self._get_rooms_for_workload(w):
                        for d in self.days:
                            for s in self.slots:
                                if all((s + offset) in self.slot_set for offset in range(w.consecutive_hours)):
                                    vars_map[(f.id, w.id, r, d, s)] = core_model.NewBoolVar(f"CV_{count}")
                                    count += 1

            lunch_map = self.data.college_settings.lunch_slot
            room_slot_vars: Dict[tuple, List] = defaultdict(list)
            faculty_slot_vars: Dict[tuple, List] = defaultdict(list)
            group_slot_vars: Dict[tuple, List] = defaultdict(list)

            for (f_id, w_id, r, d, s), var in vars_map.items():
                f = self.faculty_map[f_id]
                w = next(item for item in f.workload if item.id == w_id)
                blocked_set = {(b.day, b.time) for b in f.blocked_slots}
                daily_lunch = lunch_map.get(d)
                valid = all(
                    (s + off) != daily_lunch
                    and (s + off) in f.shift
                    and (d, s + off) not in blocked_set
                    for off in range(w.consecutive_hours)
                )
                if not valid:
                    core_model.Add(var == 0)
                    continue
                for off in range(w.consecutive_hours):
                    t = s + off
                    if r not in ("ONLINE", GHOST_ROOM_ID):
                        room_slot_vars[(r, d, t)].append(var)
                    faculty_slot_vars[(f_id, d, t)].append(var)
                    for tg in w.target_groups:
                        group_slot_vars[(tg, d, t)].append(var)

            for vlist in room_slot_vars.values():
                if len(vlist) > 1:
                    core_model.Add(sum(vlist) <= 1)
            for vlist in faculty_slot_vars.values():
                if len(vlist) > 1:
                    core_model.Add(sum(vlist) <= 1)
            for vlist in group_slot_vars.values():
                if len(vlist) > 1:
                    core_model.Add(sum(vlist) <= 1)

            assumptions: List[Any] = []
            labels: Dict[int, Dict[str, str]] = {}

            def add_assumption(label: Dict[str, str]):
                lit = core_model.NewBoolVar(f"A_{len(assumptions)}")
                core_model.AddAssumption(lit)
                assumptions.append(lit)
                labels[lit.Index()] = label
                return lit

            # Tagged HC-2 workload fulfillment
            for f in self.data.faculty:
                for w in f.workload:
                    wvars = [
                        vars_map[(f.id, w.id, r, d, s)]
                        for r in self._get_rooms_for_workload(w)
                        for d in self.days
                        for s in self.slots
                        if (f.id, w.id, r, d, s) in vars_map
                    ]
                    if wvars:
                        events_needed = w.hours // max(w.consecutive_hours, 1)
                        lit = add_assumption({
                            "type": "WORKLOAD",
                            "ref": f"{f.id}:{w.id}",
                            "message": f"{f.name} workload '{w.subject}' requires {events_needed} block(s).",
                        })
                        core_model.Add(sum(wvars) == events_needed).OnlyEnforceIf(lit)

            # Tagged HC-3 faculty load cap
            for f in self.data.faculty:
                lvars = [
                    vars_map[(f.id, w.id, r, d, s)] * w.consecutive_hours
                    for w in f.workload
                    for r in self._get_rooms_for_workload(w)
                    for d in self.days
                    for s in self.slots
                    if (f.id, w.id, r, d, s) in vars_map
                ]
                if lvars:
                    lit = add_assumption({
                        "type": "FACULTY_CAP",
                        "ref": f.id,
                        "message": f"{f.name} max_load_hrs cap is {f.max_load_hrs}h.",
                    })
                    core_model.Add(sum(lvars) <= f.max_load_hrs).OnlyEnforceIf(lit)

            # Tagged HC-9 FORCE_PIN rules
            for rule in getattr(self.data.college_settings, "custom_rules", []):
                if str(getattr(rule, "action_type", "")).upper() != "FORCE_PIN":
                    continue
                w_id_target = getattr(rule, "condition_value", "")
                try:
                    r_t, d_t, s_t = str(getattr(rule, "action_value", "||")).split("|")
                    s_int = int(s_t)
                    pin_vars = [
                        v for (fi, wi, r, d, s), v in vars_map.items()
                        if w_id_target in wi and r == r_t and d == d_t and s == s_int
                    ]
                    if pin_vars:
                        lit = add_assumption({
                            "type": "RULE",
                            "ref": str(getattr(rule, "id", "")),
                            "message": f"FORCE_PIN rule '{getattr(rule, 'id', '')}' conflicts with other constraints.",
                        })
                        core_model.Add(sum(pin_vars) == 1).OnlyEnforceIf(lit)
                except ValueError:
                    continue

            core_solver = cp_model.CpSolver()
            core_solver.parameters.max_time_in_seconds = 5.0
            core_solver.parameters.num_search_workers = 1
            if core_solver.Solve(core_model) == cp_model.INFEASIBLE:
                indices = list(core_solver.SufficientAssumptionsForInfeasibility())
                core = [labels[idx] for idx in indices if idx in labels]
                if core:
                    self._log(f"  Conflict core extracted: {len(core)} constraint(s)")
                return core
            return []
        except Exception as exc:
            self._log(f"  [WARN] Conflict core extraction skipped: {exc}")
            return []
