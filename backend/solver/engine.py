from collections import defaultdict
from dataclasses import dataclass
import logging
import math
import time
from typing import Any, Callable, Dict, List, Optional, Set, Tuple

from ortools.sat.python import cp_model  # type: ignore

from schemas.api_models import GenerationPayload
from services.schedule_utils import (
    GHOST_ROOM_DISPLAY,
    GHOST_ROOM_ID,
    build_lunch_map,
    canonical_days_and_slots,
    dedupe_target_groups,
    faculty_blocked_set,
    get_lunch_for_day,
    is_parent_child_group,
    is_physical_room,
    normalize_day,
    required_room_capacity,
)
from solver.diagnostics import analyze as analyze_payload

logger = logging.getLogger(__name__)

VarKey = Tuple[str, str, str, str, int]
SlotKey = Tuple[str, str, int]
AssumeFn = Callable[[Dict[str, str]], Any]


def _sanitize_log_text(value: Any) -> str:
    return str(value).replace("\r", " ").replace("\n", " ").replace("\x1b", "")


@dataclass(frozen=True)
class _WorkloadSpec:
    faculty_id: str
    id: str
    type: str
    subject: str
    target_groups: Tuple[str, ...]
    hours: int
    consecutive_hours: int
    required_tags: Tuple[str, ...]
    min_room_capacity: Optional[int]
    is_online: bool


class TimetableEngine:
    def __init__(self, data: GenerationPayload):
        self.data = data
        self.model = cp_model.CpModel()
        self.variables: Dict[VarKey, Any] = {}
        self.schedule: List[Dict[str, Any]] = []
        self.overflow_count: int = 0
        self.progress_log: List[str] = []
        self.unschedulable_workloads: List[Dict[str, str]] = []

        self.days, self.slots = canonical_days_and_slots(
            data.college_settings.days_active,
            data.college_settings.time_slots,
        )
        self.slot_set = set(self.slots)
        self.lunch_map = build_lunch_map(data.college_settings.lunch_slot)

        self.faculty_map: Dict[str, Any] = {f.id: f for f in data.faculty}
        self.shift_map: Dict[str, Set[int]] = {
            f.id: {h for h in f.shift if not isinstance(h, bool)}
            for f in data.faculty
        }
        self.blocked_map: Dict[str, Set[Tuple[str, int]]] = {
            f.id: faculty_blocked_set(f) for f in data.faculty
        }
        self.blocked_prefix_map: Dict[str, Set[Tuple[str, int]]] = {
            fid: {(d[:3] if len(d) >= 3 else d, t) for d, t in bset}
            for fid, bset in self.blocked_map.items()
        }

        # Build immutable local workload specs without mutating caller's payload
        self.workload_map: Dict[Tuple[str, str], _WorkloadSpec] = {}
        self.faculty_workloads: Dict[str, List[_WorkloadSpec]] = defaultdict(list)

        for f in self.data.faculty:
            for w in f.workload:
                consec = w.consecutive_hours
                hrs = w.hours
                if consec <= 0:
                    raise ValueError(
                        f"Workload '{w.id}' for faculty '{f.id}' has invalid consecutive_hours={consec}."
                    )
                if consec > hrs:
                    self._log(
                        f"[AUTO-FIX] {_sanitize_log_text(f.name)}: '{_sanitize_log_text(w.subject)}' "
                        f"consecutive_hours capped from {consec} to {hrs}"
                    )
                    consec = hrs
                if hrs % consec != 0:
                    fixed = consec * math.ceil(hrs / consec)
                    self._log(
                        f"[AUTO-FIX] {_sanitize_log_text(f.name)}: '{_sanitize_log_text(w.subject)}' "
                        f"hours rounded {hrs}->{fixed} to be divisible by consecutive={consec}"
                    )
                    hrs = fixed

                spec = _WorkloadSpec(
                    faculty_id=f.id,
                    id=w.id,
                    type=w.type,
                    subject=w.subject,
                    target_groups=tuple(dedupe_target_groups(w.target_groups)),
                    hours=hrs,
                    consecutive_hours=consec,
                    required_tags=tuple(w.required_tags or ()),
                    min_room_capacity=w.min_room_capacity,
                    is_online=w.is_online,
                )
                self.workload_map[(f.id, w.id)] = spec
                self.faculty_workloads[f.id].append(spec)

        # Cache eligible rooms keyed by (faculty_id, workload_id)
        self._room_cache: Dict[Tuple[str, str], List[str]] = {}
        self._faculty_slot_vars: Dict[SlotKey, List[Any]] = {}
        self._physical_rooms = [r for r in data.rooms_config.rooms if is_physical_room(r)]

        self._log_init()

    def _reset_run_state(self) -> None:
        self.model = cp_model.CpModel()
        self.variables = {}
        self.schedule = []
        self.overflow_count = 0
        self.unschedulable_workloads = []
        self._faculty_slot_vars = {}

    def _log(self, msg: str) -> None:
        clean = _sanitize_log_text(msg)
        logger.debug(clean)
        self.progress_log.append(clean)

    def _log_init(self) -> None:
        self._log("=" * 55)
        self._log("  ShiftSync CP-SAT Engine - Initializing")
        self._log("=" * 55)
        self._log(f"  Days: {self.days}  ({len(self.days)} working days)")
        self._log(f"  Slots per day: {len(self.slots)}")
        self._log(f"  Physical rooms: {len(self._physical_rooms)}")
        self._log(f"  Faculty: {len(self.data.faculty)}")
        total_events = sum(
            spec.hours // spec.consecutive_hours
            for spec in self.workload_map.values()
        )
        self._log(f"  Total events to schedule: {total_events}")
        self._log("=" * 55)

    def _required_capacity(self, w: Any) -> int:
        group_sizes = getattr(self.data.college_settings, "group_sizes", None) or {}
        return required_room_capacity(w, group_sizes)

    def _get_rooms_for_workload(self, w: Any, faculty_id: Optional[str] = None) -> List[str]:
        """Cached room resolution keyed by (faculty_id, workload_id)."""
        f_key = faculty_id if faculty_id is not None else getattr(w, "faculty_id", "__default__")
        cache_key = (str(f_key), str(w.id))
        if cache_key in self._room_cache:
            return self._room_cache[cache_key]

        if getattr(w, "is_online", False):
            result = ["ONLINE"]
        else:
            required_cap = self._required_capacity(w)
            req_tags = getattr(w, "required_tags", ())
            valid = [
                r.id for r in self._physical_rooms
                if all(tag in r.tags for tag in req_tags)
                and (required_cap <= 0 or r.capacity >= required_cap)
            ]
            result = valid if valid else [GHOST_ROOM_ID]

        self._room_cache[cache_key] = result
        return result

    def _is_slot_block_valid(self, f_id: str, d: str, start: int, consec: int) -> bool:
        d_norm = normalize_day(d)
        d_pref = d_norm[:3] if len(d_norm) >= 3 else d_norm
        daily_lunch = get_lunch_for_day(self.lunch_map, d)
        shift = self.shift_map[f_id]
        blocked = self.blocked_map[f_id]
        blocked_pref = self.blocked_prefix_map[f_id]

        for offset in range(consec):
            t = start + offset
            if t not in self.slot_set:
                return False
            if t == daily_lunch or t not in shift:
                return False
            if (d_norm, t) in blocked or (d_pref, t) in blocked_pref:
                return False
        return True

    def _contiguous_fatigue_windows(self, day: str, window_size: int) -> List[List[int]]:
        """Only return truly consecutive integer hour windows that do not cross lunch."""
        daily_lunch = get_lunch_for_day(self.lunch_map, day)
        windows: List[List[int]] = []
        for i in range(len(self.slots) - window_size + 1):
            window = self.slots[i: i + window_size]
            if any(s == daily_lunch for s in window):
                continue
            if all(window[j + 1] == window[j] + 1 for j in range(window_size - 1)):
                windows.append(window)
        return windows

    def _create_variables_on(
        self,
        target_model: cp_model.CpModel,
        prefix: str = "V",
    ) -> Dict[VarKey, Any]:
        """Create only shift-, lunch-, and blocked-valid decision variables."""
        vars_map: Dict[VarKey, Any] = {}
        count = 0
        for f in self.data.faculty:
            for spec in self.faculty_workloads[f.id]:
                valid_rooms = self._get_rooms_for_workload(spec, f.id)
                for r in valid_rooms:
                    for d in self.days:
                        for s in self.slots:
                            if self._is_slot_block_valid(f.id, d, s, spec.consecutive_hours):
                                key: VarKey = (f.id, spec.id, r, d, s)
                                vars_map[key] = target_model.new_bool_var(f"{prefix}_{count}")
                                count += 1
        return vars_map

    def _build_overlap_indexes(
        self,
        vars_map: Dict[VarKey, Any],
    ) -> Tuple[Dict[SlotKey, List[Any]], Dict[SlotKey, List[Any]], Dict[SlotKey, List[Any]]]:
        room_slot_vars: Dict[SlotKey, List[Any]] = defaultdict(list)
        faculty_slot_vars: Dict[SlotKey, List[Any]] = defaultdict(list)
        group_slot_vars: Dict[SlotKey, List[Any]] = defaultdict(list)

        for (f_id, w_id, r, d, s), var in vars_map.items():
            spec = self.workload_map[(f_id, w_id)]
            for offset in range(spec.consecutive_hours):
                t = s + offset
                if r not in ("ONLINE", GHOST_ROOM_ID):
                    room_slot_vars[(r, d, t)].append(var)
                faculty_slot_vars[(f_id, d, t)].append(var)
                for tg in spec.target_groups:
                    group_slot_vars[(tg, d, t)].append(var)

        return room_slot_vars, faculty_slot_vars, group_slot_vars

    def _apply_structural_constraints(
        self,
        target_model: cp_model.CpModel,
        room_slot_vars: Dict[SlotKey, List[Any]],
        faculty_slot_vars: Dict[SlotKey, List[Any]],
        group_slot_vars: Dict[SlotKey, List[Any]],
    ) -> None:
        # HC-4: Room no-double-booking
        for vlist in room_slot_vars.values():
            if len(vlist) > 1:
                target_model.add(sum(vlist) <= 1)

        # HC-5: Faculty no-double-booking
        for vlist in faculty_slot_vars.values():
            if len(vlist) > 1:
                target_model.add(sum(vlist) <= 1)

        # HC-6: Student group no-overlap
        for vlist in group_slot_vars.values():
            if len(vlist) > 1:
                target_model.add(sum(vlist) <= 1)

        # HC-7: Parent-child subgroup guard (delimiter/boundary-aware, all session types)
        all_targets = {tg for spec in self.workload_map.values() for tg in spec.target_groups}
        parent_pairs: List[Tuple[str, str]] = [
            (parent_t, child_t)
            for parent_t in all_targets
            for child_t in all_targets
            if is_parent_child_group(parent_t, child_t)
        ]
        for parent_t, child_t in parent_pairs:
            for d in self.days:
                for s in self.slots:
                    pvars = group_slot_vars.get((parent_t, d, s), [])
                    if not pvars:
                        continue
                    cvars = group_slot_vars.get((child_t, d, s), [])
                    if cvars:
                        target_model.add(sum(pvars) + sum(cvars) <= 1)

        # HC-8: Fatigue limit on truly contiguous non-lunch windows
        for f in self.data.faculty:
            fatigue_limit = int(getattr(f, "max_continuous_hrs", 3))
            window_size = fatigue_limit + 1
            for d in self.days:
                windows = self._contiguous_fatigue_windows(d, window_size)
                for window in windows:
                    wvars = [
                        v
                        for s in window
                        for v in faculty_slot_vars.get((f.id, d, s), [])
                    ]
                    if wvars:
                        target_model.add(sum(wvars) <= fatigue_limit)

    def _create_variables(self) -> None:
        self._log("\n[STEP 1/4] Creating decision variables...")
        self.variables = self._create_variables_on(self.model, prefix="V")
        self._log(f"  Created {len(self.variables)} valid variables.")

    def _apply_hard_constraints(self) -> None:
        self._log("\n[STEP 2/4] Applying hard constraints...")
        room_slot_vars, faculty_slot_vars, group_slot_vars = self._build_overlap_indexes(self.variables)
        self._apply_structural_constraints(self.model, room_slot_vars, faculty_slot_vars, group_slot_vars)
        self._log("  [HC-1/4/5/6/7/8] Overlap, subgroup, and fatigue constraints applied.")

        # HC-2: Workload fulfillment (never silently skip empty work_vars!)
        self._log("  [HC-2] Workload fulfillment...")
        for f in self.data.faculty:
            for spec in self.faculty_workloads[f.id]:
                events_needed = spec.hours // spec.consecutive_hours
                valid_rooms = self._get_rooms_for_workload(spec, f.id)
                work_vars = [
                    self.variables[(f.id, spec.id, r, d, s)]
                    for r in valid_rooms
                    for d in self.days
                    for s in self.slots
                    if (f.id, spec.id, r, d, s) in self.variables
                ]
                if events_needed > 0 and not work_vars:
                    msg = (
                        f"{f.name} workload '{spec.subject}' requires {events_needed} block(s) "
                        f"of {spec.consecutive_hours}h, but no valid slots exist."
                    )
                    self.unschedulable_workloads.append({
                        "type": "WORKLOAD_NO_SLOTS",
                        "ref": f"{f.id}:{spec.id}",
                        "message": msg,
                    })
                    self._log(f"  [INFEASIBLE] {msg}")
                    continue
                if work_vars:
                    self.model.add(sum(work_vars) == events_needed)

        # HC-3: Faculty load cap
        self._log("  [HC-3] Faculty load caps...")
        for f in self.data.faculty:
            load_vars = [
                self.variables[(f.id, spec.id, r, d, s)] * spec.consecutive_hours
                for spec in self.faculty_workloads[f.id]
                for r in self._get_rooms_for_workload(spec, f.id)
                for d in self.days
                for s in self.slots
                if (f.id, spec.id, r, d, s) in self.variables
            ]
            if load_vars:
                self.model.add(sum(load_vars) <= f.max_load_hrs)

        # HC-9: Custom rules (FORCE_PIN, RESTRICT_TIME, FORCE_ROOM)
        self._apply_custom_rules_on(self.model, self.variables, assume_fn=None)
        self._faculty_slot_vars = faculty_slot_vars
        self._log("  All hard constraints applied.")

    def _apply_custom_rules_on(
        self,
        target_model: cp_model.CpModel,
        vars_map: Dict[VarKey, Any],
        assume_fn: Optional[AssumeFn] = None,
    ) -> None:
        for rule in getattr(self.data.college_settings, "custom_rules", []):
            rule_id = str(getattr(rule, "id", "?"))
            action_type = str(getattr(rule, "action_type", "")).upper()
            action_val = getattr(rule, "action_value", None)

            if action_type == "FORCE_PIN":
                cond_val = str(getattr(rule, "condition_value", "")).strip()
                if not cond_val:
                    self._log(f"  [WARN] Ignoring FORCE_PIN rule '{rule_id}' with empty condition_value.")
                    continue
                try:
                    r_t, d_t, s_t = str(action_val or "||").split("|")
                    r_target = r_t.strip()
                    d_norm_target = normalize_day(d_t)
                    s_int = int(s_t.strip())
                except ValueError:
                    self._log(f"  [WARN] Ignoring malformed FORCE_PIN rule: {rule_id}")
                    continue

                pin_vars = [
                    v
                    for (fi, wi, r, d, s), v in vars_map.items()
                    if self._rule_matches_workload(rule, fi, self.workload_map[(fi, wi)])
                    and r == r_target
                    and normalize_day(d) == d_norm_target
                    and s == s_int
                ]
                if not pin_vars:
                    msg = f"FORCE_PIN rule '{rule_id}' matches no valid slots ({r_target}|{d_t}|{s_int})."
                    if assume_fn is None:
                        self.unschedulable_workloads.append({
                            "type": "RULE",
                            "ref": rule_id,
                            "message": msg,
                        })
                        self._log(f"  [INFEASIBLE] {msg}")
                    continue
                if assume_fn is not None:
                    lit = assume_fn({
                        "type": "RULE",
                        "ref": rule_id,
                        "message": f"FORCE_PIN rule '{rule_id}' conflicts with other constraints.",
                    })
                    target_model.add(sum(pin_vars) == 1).only_enforce_if(lit)
                else:
                    target_model.add(sum(pin_vars) == 1)

            elif action_type == "RESTRICT_TIME":
                restricted = self._parse_restricted_slots(action_val)
                if not restricted:
                    self._log(f"  [WARN] Ignoring malformed RESTRICT_TIME rule: {rule_id}")
                    continue
                blocked_vars: List[Any] = []
                for (fi, wi, r, d, s), v in vars_map.items():
                    spec = self.workload_map[(fi, wi)]
                    if not self._rule_matches_workload(rule, fi, spec):
                        continue
                    d_norm = normalize_day(d)
                    d_pref = d_norm[:3] if len(d_norm) >= 3 else d_norm
                    for offset in range(spec.consecutive_hours):
                        t = s + offset
                        if (None, t) in restricted or (d_norm, t) in restricted or (d_pref, t) in restricted:
                            blocked_vars.append(v)
                            break
                if blocked_vars:
                    if assume_fn is not None:
                        lit = assume_fn({
                            "type": "RULE",
                            "ref": rule_id,
                            "message": f"RESTRICT_TIME rule '{rule_id}' blocks required slots.",
                        })
                        for bv in blocked_vars:
                            target_model.add(bv == 0).only_enforce_if(lit)
                    else:
                        for bv in blocked_vars:
                            target_model.add(bv == 0)

            elif action_type == "FORCE_ROOM":
                target_room = str(action_val or "").strip()
                if not target_room:
                    self._log(f"  [WARN] Ignoring malformed FORCE_ROOM rule: {rule_id}")
                    continue
                matched_any = False
                disallowed_vars: List[Any] = []
                allowed_exists = False
                for (fi, wi, r, d, s), v in vars_map.items():
                    spec = self.workload_map[(fi, wi)]
                    if not self._rule_matches_workload(rule, fi, spec):
                        continue
                    matched_any = True
                    if r == target_room:
                        allowed_exists = True
                    else:
                        disallowed_vars.append(v)
                if matched_any and not allowed_exists and assume_fn is None:
                    msg = f"FORCE_ROOM rule '{rule_id}' targets ineligible or missing room '{target_room}'."
                    self.unschedulable_workloads.append({
                        "type": "RULE",
                        "ref": rule_id,
                        "message": msg,
                    })
                    self._log(f"  [INFEASIBLE] {msg}")
                    continue
                if disallowed_vars:
                    if assume_fn is not None:
                        lit = assume_fn({
                            "type": "RULE",
                            "ref": rule_id,
                            "message": f"FORCE_ROOM rule '{rule_id}' conflicts with room/time availability.",
                        })
                        for dv in disallowed_vars:
                            target_model.add(dv == 0).only_enforce_if(lit)
                    else:
                        for dv in disallowed_vars:
                            target_model.add(dv == 0)

    @staticmethod
    def _rule_matches_workload(rule: Any, faculty_id: str, workload: _WorkloadSpec) -> bool:
        field = str(getattr(rule, "condition_field", "")).strip().lower()
        op = str(getattr(rule, "condition_operator", "EQUALS")).strip().upper()
        needle = str(getattr(rule, "condition_value", "")).strip().lower()
        if not needle:
            return False

        if field == "subject":
            values = [workload.subject.lower()]
        elif field == "faculty_id":
            values = [faculty_id.lower()]
        elif field in ("target_group", "target_groups"):
            values = [tg.lower() for tg in workload.target_groups]
        elif field == "workload_id":
            values = [workload.id.lower()]
        elif field == "type":
            values = [workload.type.lower()]
        else:
            return False

        if op == "CONTAINS":
            return any(needle in val for val in values)
        if op == "EQUALS":
            return any(val == needle for val in values)
        return False

    @staticmethod
    def _parse_restricted_slots(action_value: Any) -> Set[Tuple[Optional[str], int]]:
        restricted: Set[Tuple[Optional[str], int]] = set()
        items = action_value if isinstance(action_value, list) else [action_value]
        for item in items:
            if item is None or isinstance(item, bool):
                continue
            if isinstance(item, int):
                restricted.add((None, item))
            elif isinstance(item, dict):
                try:
                    raw_time = item["time"]
                    if isinstance(raw_time, bool):
                        continue
                    t = int(str(raw_time).split(":")[0])
                    day = normalize_day(item["day"]) if item.get("day") else None
                    restricted.add((day, t))
                except (KeyError, ValueError):
                    continue
            elif isinstance(item, str):
                raw = item.strip()
                if "|" in raw:
                    parts = raw.split("|", 1)
                    try:
                        restricted.add((normalize_day(parts[0]), int(parts[1].split(":")[0])))
                    except ValueError:
                        continue
                else:
                    try:
                        restricted.add((None, int(raw.split(":")[0])))
                    except ValueError:
                        continue
        return restricted

    def _apply_objective(self) -> None:
        self._log("\n[STEP 3/4] Building soft objective...")
        prefs = self.data.college_settings.solver_preferences
        late_slots = set(self.slots[len(self.slots) * 3 // 4:])
        mid_slot = self.slots[len(self.slots) // 2] if self.slots else 12
        penalties: List[Any] = []

        for (f_id, w_id, r, d, s), var in self.variables.items():
            spec = self.workload_map[(f_id, w_id)]
            hrs = spec.consecutive_hours
            if r == GHOST_ROOM_ID:
                if prefs.ghost_room_penalty > 0:
                    penalties.append(var * (prefs.ghost_room_penalty * hrs))
                continue
            if prefs.late_slot_penalty > 0 and s in late_slots:
                penalties.append(var * (prefs.late_slot_penalty * hrs))
            if prefs.prefer_period and prefs.period_penalty > 0:
                cutoff = get_lunch_for_day(self.lunch_map, d)
                if cutoff is None:
                    cutoff = mid_slot
                if prefs.prefer_period == "morning" and s >= cutoff:
                    penalties.append(var * (prefs.period_penalty * hrs))
                elif prefs.prefer_period == "afternoon" and s < cutoff:
                    penalties.append(var * (prefs.period_penalty * hrs))

        # Idle-gap compactness penalty (skip faculty with < 2 total hours)
        if prefs.idle_gap_penalty > 0:
            for f in self.data.faculty:
                total_hrs = sum(spec.hours for spec in self.faculty_workloads[f.id])
                if total_hrs < 2:
                    continue
                for d in self.days:
                    daily_lunch = get_lunch_for_day(self.lunch_map, d)
                    active_slots = [s for s in self.slots if s != daily_lunch]
                    active_indices = [
                        s for s in active_slots if self._faculty_slot_vars.get((f.id, d, s))
                    ]
                    if len(active_indices) < 2:
                        continue
                    n = len(active_slots)
                    if n < 3:
                        continue
                    busy: List[Any] = []
                    for s in active_slots:
                        svars = self._faculty_slot_vars.get((f.id, d, s), [])
                        b = self.model.new_bool_var(f"busy_{f.id}_{d}_{s}")
                        if svars:
                            self.model.add(b == sum(svars))
                        else:
                            self.model.add(b == 0)
                        busy.append(b)
                    prefix_any = [self.model.new_bool_var(f"pre_{f.id}_{d}_{i}") for i in range(n)]
                    self.model.add(prefix_any[0] == busy[0])
                    for i in range(1, n):
                        self.model.add_max_equality(prefix_any[i], [prefix_any[i - 1], busy[i]])
                    suffix_any = [self.model.new_bool_var(f"suf_{f.id}_{d}_{i}") for i in range(n)]
                    self.model.add(suffix_any[n - 1] == busy[n - 1])
                    for i in range(n - 2, -1, -1):
                        self.model.add_max_equality(suffix_any[i], [suffix_any[i + 1], busy[i]])
                    for i in range(1, n - 1):
                        gap = self.model.new_bool_var(f"gap_{f.id}_{d}_{i}")
                        self.model.add(gap >= prefix_any[i - 1] + suffix_any[i + 1] - busy[i] - 1)
                        penalties.append(gap * prefs.idle_gap_penalty)

        # Daily load-balance penalty (minimize peak teaching hours/day per faculty)
        if prefs.balance_daily_load_penalty > 0 and self.days:
            max_possible_day = max(1, len(self.slots))
            for f in self.data.faculty:
                if not self.faculty_workloads[f.id]:
                    continue
                peak = self.model.new_int_var(0, max_possible_day, f"peak_{f.id}")
                for d in self.days:
                    dvars = [
                        v for s in self.slots
                        for v in self._faculty_slot_vars.get((f.id, d, s), [])
                    ]
                    if dvars:
                        self.model.add(peak >= sum(dvars))
                penalties.append(peak * prefs.balance_daily_load_penalty)

        if penalties:
            self.model.minimize(sum(penalties))
        self._log(f"  {len(penalties)} soft penalty terms.")

    def _compute_score(self, solver: cp_model.CpSolver) -> int:
        late_slots = set(self.slots[len(self.slots) * 3 // 4:])
        late_hours = sum(
            self.workload_map[(fi, wi)].consecutive_hours
            for (fi, wi, r, _, s), v in self.variables.items()
            if r != GHOST_ROOM_ID and s in late_slots and solver.value(v) == 1
        )
        # Single ghost penalty per overflow hour (no double-counting blocks + hours)
        return max(0, min(100, 100 - self.overflow_count * 5 - late_hours * 1))

    def _build_diagnosis(self, include_core: bool = True) -> Dict[str, Any]:
        report = analyze_payload(self.data)
        issues = [
            {
                "type": item["constraint"].upper().replace(" ", "_"),
                "message": item["message"],
                "fix": item["fix_hint"],
            }
            for item in (report["critical"] + report["warnings"])
        ]
        if not issues:
            issues.append({
                "type": "CONSTRAINT_CONFLICT",
                "message": "Constraints are too tight - no valid schedule exists.",
                "fix": "Reduce consecutive_hours, add rooms/slots, or split groups.",
            })

        diagnosis: Dict[str, Any] = {
            **report,
            "issues": issues,
            "total_issues": len(issues),
        }

        if include_core:
            if self.unschedulable_workloads:
                diagnosis["conflict_core"] = list(self.unschedulable_workloads)
                diagnosis["conflict_core_status"] = "PROVEN"
            else:
                core, core_status = self._extract_infeasible_core()
                diagnosis["conflict_core"] = core
                diagnosis["conflict_core_status"] = core_status

        return diagnosis

    def generate(self) -> Dict[str, Any]:
        t0 = time.time()
        self._reset_run_state()
        self._create_variables()
        self._apply_hard_constraints()

        if self.unschedulable_workloads:
            elapsed = round(time.time() - t0, 2)
            diagnosis = self._build_diagnosis(include_core=True)
            self._log(f"  Early infeasibility detected in {elapsed}s.")
            self._log("=" * 55)
            return {
                "status": "infeasible",
                "message": "No valid slots exist for one or more required workloads or rules.",
                "solver_status": "INFEASIBLE",
                "solve_time_seconds": elapsed,
                "overflow_count": 0,
                "optimality_score": 0,
                "progress_log": self.progress_log,
                "diagnosis": diagnosis,
                "schedule": [],
            }

        self._apply_objective()

        prefs = self.data.college_settings.solver_preferences
        seed_note = f", seed={prefs.random_seed}" if prefs.random_seed is not None else ""
        self._log(
            f"\n[STEP 4/4] Running CP-SAT solver ({prefs.max_time_seconds:g}s limit, "
            f"{prefs.num_search_workers} workers{seed_note})..."
        )
        solver = cp_model.CpSolver()
        solver.parameters.max_time_in_seconds = prefs.max_time_seconds
        solver.parameters.num_search_workers = prefs.num_search_workers
        if prefs.random_seed is not None:
            solver.parameters.random_seed = prefs.random_seed
        status = solver.solve(self.model)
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
                if solver.value(var) == 1:
                    faculty = self.faculty_map[f_id]
                    spec = self.workload_map[(f_id, w_id)]
                    is_overflow = r == GHOST_ROOM_ID
                    if is_overflow:
                        self.overflow_count += spec.consecutive_hours
                    for offset in range(spec.consecutive_hours):
                        self.schedule.append({
                            "workload_id": w_id,
                            "faculty_id": f_id,
                            "faculty_name": faculty.name,
                            "subject": spec.subject,
                            "targets": list(spec.target_groups),
                            "type": spec.type,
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

        if status == cp_model.MODEL_INVALID:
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

        if status == cp_model.UNKNOWN:
            diagnosis = self._build_diagnosis(include_core=False)
            self._log(f"  TIMEOUT after {elapsed}s.")
            self._log("=" * 55)
            return {
                "status": "timeout",
                "message": f"Solver timed out after {elapsed}s before finding a feasible schedule.",
                "solver_status": status_name,
                "solve_time_seconds": elapsed,
                "overflow_count": 0,
                "optimality_score": 0,
                "progress_log": self.progress_log,
                "diagnosis": diagnosis,
                "schedule": [],
            }

        diagnosis = self._build_diagnosis(include_core=True)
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

    def _extract_infeasible_core(self) -> Tuple[List[Dict[str, str]], str]:
        """Extract a sufficient assumption core using the same hard constraint builders."""
        try:
            core_model = cp_model.CpModel()
            vars_map = self._create_variables_on(core_model, prefix="CV")
            room_slot_vars, faculty_slot_vars, group_slot_vars = self._build_overlap_indexes(vars_map)
            self._apply_structural_constraints(core_model, room_slot_vars, faculty_slot_vars, group_slot_vars)

            assumptions: List[Any] = []
            labels: Dict[int, Dict[str, str]] = {}

            def add_assumption(label: Dict[str, str]) -> Any:
                lit = core_model.new_bool_var(f"A_{len(assumptions)}")
                core_model.add_assumption(lit)
                assumptions.append(lit)
                labels[lit.Index()] = label
                return lit

            # Tagged HC-2 workload fulfillment
            for f in self.data.faculty:
                for spec in self.faculty_workloads[f.id]:
                    wvars = [
                        vars_map[(f.id, spec.id, r, d, s)]
                        for r in self._get_rooms_for_workload(spec, f.id)
                        for d in self.days
                        for s in self.slots
                        if (f.id, spec.id, r, d, s) in vars_map
                    ]
                    if wvars:
                        events_needed = spec.hours // spec.consecutive_hours
                        lit = add_assumption({
                            "type": "WORKLOAD",
                            "ref": f"{f.id}:{spec.id}",
                            "message": f"{f.name} workload '{spec.subject}' requires {events_needed} block(s).",
                        })
                        core_model.add(sum(wvars) == events_needed).only_enforce_if(lit)

            # Tagged HC-3 faculty load cap
            for f in self.data.faculty:
                lvars = [
                    vars_map[(f.id, spec.id, r, d, s)] * spec.consecutive_hours
                    for spec in self.faculty_workloads[f.id]
                    for r in self._get_rooms_for_workload(spec, f.id)
                    for d in self.days
                    for s in self.slots
                    if (f.id, spec.id, r, d, s) in vars_map
                ]
                if lvars:
                    lit = add_assumption({
                        "type": "FACULTY_CAP",
                        "ref": f.id,
                        "message": f"{f.name} max_load_hrs cap is {f.max_load_hrs}h.",
                    })
                    core_model.add(sum(lvars) <= f.max_load_hrs).only_enforce_if(lit)

            # Tagged HC-9 custom rules (FORCE_PIN, RESTRICT_TIME, FORCE_ROOM)
            self._apply_custom_rules_on(core_model, vars_map, assume_fn=add_assumption)

            core_solver = cp_model.CpSolver()
            core_solver.parameters.max_time_in_seconds = 5.0
            core_solver.parameters.num_search_workers = 1
            core_status = core_solver.solve(core_model)
            if core_status == cp_model.INFEASIBLE:
                indices = list(core_solver.sufficient_assumptions_for_infeasibility())
                core = [labels[idx] for idx in indices if idx in labels]
                if core:
                    self._log(f"  Conflict core extracted: {len(core)} constraint(s)")
                return core, "PROVEN"
            if core_status == cp_model.UNKNOWN:
                self._log("  [WARN] Conflict core solver timed out after 5s.")
                return [], "TIMEOUT"
            return [], "NONE"
        except Exception as exc:
            self._log(f"  [WARN] Conflict core extraction skipped: {exc}")
            return [], "ERROR"
