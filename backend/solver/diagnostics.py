"""
Bottleneck Diagnostics / Conflict Refiner.
Single canonical analyzer used by both /api/v1/readiness and the CP-SAT solver.
"""
from dataclasses import dataclass
from typing import Any, Dict, List, Literal, Set

from schemas.api_models import GenerationPayload
from services.schedule_utils import (
    build_lunch_map,
    canonical_days_and_slots,
    dedupe_target_groups,
    faculty_available_slots,
    get_lunch_for_day,
    has_contiguous_block,
    is_parent_child_group,
    normalize_day,
    physical_rooms,
    required_room_capacity,
    usable_week_slots,
)


@dataclass
class Issue:
    severity: Literal["critical", "warning"]
    constraint: str        # Short name, e.g. "Workload Demand vs Capacity"
    entity: str            # Human-readable entity, e.g. faculty name / division
    message: str           # Plain-English explanation with exact numbers
    fix_hint: str          # Actionable instruction
    tab_hint: str = ""     # Frontend tab to open: "rooms" | "faculty" | "workloads" | "global"


def _check_no_rooms(payload: GenerationPayload) -> List[Issue]:
    phys = physical_rooms(payload.rooms_config.rooms)
    if not phys:
        return [Issue(
            severity="critical",
            constraint="Room Configuration",
            entity="Institution",
            message="No physical rooms are configured. The solver has no physical space to assign any class.",
            fix_hint="Add at least one room in Data Manager -> Rooms.",
            tab_hint="rooms",
        )]
    return []


def _check_no_time_slots(days: List[str], slots: List[int], lunch_map: Dict[str, int]) -> List[Issue]:
    issues: List[Issue] = []
    if not slots:
        issues.append(Issue(
            severity="critical",
            constraint="Global Time Slots",
            entity="College Settings",
            message="No time slots are defined. The solver has no hours to schedule into.",
            fix_hint="Add time slots in Global Settings (e.g. [8, 9, 10, 11, 12, 13, 14, 15]).",
            tab_hint="global",
        ))
    if not days:
        issues.append(Issue(
            severity="critical",
            constraint="Active Days",
            entity="College Settings",
            message="No active days are defined.",
            fix_hint="Add days in Global Settings (e.g. ['Mon','Tue','Wed','Thu','Fri']).",
            tab_hint="global",
        ))
    if days and slots and usable_week_slots(days, slots, lunch_map) <= 0:
        issues.append(Issue(
            severity="critical",
            constraint="Global Time Slots",
            entity="College Settings",
            message="Every configured time slot is occupied by a lunch break, leaving 0 teachable hours.",
            fix_hint="Adjust lunch_slot or expand time_slots in Global Settings.",
            tab_hint="global",
        ))
    return issues


def _check_demand_vs_capacity(
    payload: GenerationPayload,
    days: List[str],
    slots: List[int],
    lunch_map: Dict[str, int],
) -> List[Issue]:
    usable = usable_week_slots(days, slots, lunch_map)
    phys = physical_rooms(payload.rooms_config.rooms)
    room_count = len(phys)
    available = usable * room_count
    demanded = sum(
        w.hours for f in payload.faculty for w in f.workload if not w.is_online
    )
    if demanded > available:
        if usable <= 0:
            fix_hint = "Add teachable time slots (outside lunch) in Global Settings."
        else:
            extra_rooms = -(-(demanded - available) // usable)
            fix_hint = (
                f"Add {extra_rooms} more room(s), extend daily time slots, "
                f"or reduce total workload hours by {demanded - available}."
            )
        return [Issue(
            severity="critical",
            constraint="Workload Demand vs Capacity",
            entity="Institution",
            message=(
                f"Total physical class demand is {demanded} hrs/week, but "
                f"{room_count} physical room(s) x {usable} usable slot(s) "
                f"= only {available} hrs available."
            ),
            fix_hint=fix_hint,
            tab_hint="rooms",
        )]
    return []


def _check_workload_integrity(
    payload: GenerationPayload,
    days: List[str],
    slots: List[int],
    lunch_map: Dict[str, int],
) -> List[Issue]:
    issues: List[Issue] = []
    for f in payload.faculty:
        for w in f.workload:
            if w.consecutive_hours <= 0:
                issues.append(Issue(
                    severity="critical",
                    constraint="Workload Block Integrity",
                    entity=f"{f.name} -> {w.subject}",
                    message=f"'{w.subject}' has consecutive_hours={w.consecutive_hours}, which must be >= 1.",
                    fix_hint="Set consecutive_hours to at least 1.",
                    tab_hint="workloads",
                ))
                continue
            if w.hours % w.consecutive_hours != 0:
                issues.append(Issue(
                    severity="critical",
                    constraint="Workload Block Integrity",
                    entity=f"{f.name} -> {w.subject}",
                    message=(
                        f"'{w.subject}' has weekly_hours={w.hours} which is not divisible "
                        f"by consecutive_hours={w.consecutive_hours}."
                    ),
                    fix_hint="Adjust weekly_hours to a multiple of consecutive_hours.",
                    tab_hint="workloads",
                ))
                continue
            if days and slots:
                fits = any(
                    has_contiguous_block(slots, w.consecutive_hours, get_lunch_for_day(lunch_map, d))
                    for d in days
                )
                if not fits:
                    issues.append(Issue(
                        severity="critical",
                        constraint="Workload Block Fit",
                        entity=f"{f.name} -> {w.subject}",
                        message=(
                            f"'{w.subject}' requires {w.consecutive_hours} consecutive hour(s), "
                            f"which cannot fit contiguously in the active time_slots."
                        ),
                        fix_hint="Add contiguous hours to time_slots or reduce consecutive_hours.",
                        tab_hint="global",
                    ))
    return issues


def _check_faculty_shift_vs_load(
    payload: GenerationPayload,
    days: List[str],
    slots: List[int],
    lunch_map: Dict[str, int],
) -> List[Issue]:
    issues: List[Issue] = []
    for f in payload.faculty:
        load = sum(w.hours for w in f.workload)
        if load == 0:
            continue
        available = len(faculty_available_slots(f, days, slots, lunch_map))
        unique_blocked = {(normalize_day(b.day), int(b.time)) for b in f.blocked_slots}
        if load > available:
            issues.append(Issue(
                severity="critical",
                constraint="Faculty Shift vs Workload",
                entity=f.name,
                message=(
                    f"{f.name} has {load} hrs of assigned workload but their shift "
                    f"only covers {available} teachable hrs/week "
                    f"(after intersecting global slots, removing lunch and {len(unique_blocked)} blocked slot(s))."
                ),
                fix_hint=(
                    f"Extend {f.name}'s shift hours to cover at least {load} hrs/week, "
                    f"or reduce their workload by {load - available} hrs."
                ),
                tab_hint="faculty",
            ))
        if load > f.max_load_hrs:
            issues.append(Issue(
                severity="critical",
                constraint="Faculty Contract Limit",
                entity=f.name,
                message=(
                    f"{f.name} has {load} hrs of workload but their contract cap is {f.max_load_hrs} hrs."
                ),
                fix_hint=(
                    f"Increase {f.name}'s max load to at least {load} hrs, "
                    f"or reassign {load - f.max_load_hrs} hr(s) of their workload."
                ),
                tab_hint="faculty",
            ))
    return issues


def _check_tag_and_capacity_mismatches(payload: GenerationPayload) -> List[Issue]:
    """Workloads whose required_tags or capacity match NO single physical room."""
    issues: List[Issue] = []
    phys = physical_rooms(payload.rooms_config.rooms)
    group_sizes = getattr(payload.college_settings, "group_sizes", None) or {}
    for f in payload.faculty:
        for w in f.workload:
            if w.is_online:
                continue
            req_cap = required_room_capacity(w, group_sizes)
            if not w.required_tags and req_cap <= 0:
                continue
            matching = [
                r for r in phys
                if all(tag in r.tags for tag in w.required_tags)
                and (req_cap <= 0 or r.capacity >= req_cap)
            ]
            if not matching:
                if w.required_tags and req_cap > 0:
                    detail = f"tags {w.required_tags} and capacity >= {req_cap}"
                elif w.required_tags:
                    detail = f"tags {w.required_tags}"
                else:
                    detail = f"capacity >= {req_cap}"
                issues.append(Issue(
                    severity="warning",
                    constraint="Room Tag Match",
                    entity=f"{f.name} -> {w.subject}",
                    message=(
                        f"'{w.subject}' requires {detail}, but no single physical room satisfies it. "
                        f"This workload will fall back to overflow (ghost room)."
                    ),
                    fix_hint=(
                        f"Add a physical room satisfying {detail}, or relax requirements for '{w.subject}'."
                    ),
                    tab_hint="rooms",
                ))
    return issues


def _check_division_overload(
    payload: GenerationPayload,
    days: List[str],
    slots: List[int],
    lunch_map: Dict[str, int],
) -> List[Issue]:
    issues: List[Issue] = []
    max_hrs = usable_week_slots(days, slots, lunch_map)
    if max_hrs <= 0:
        return issues

    tg_hours: Dict[str, int] = {}
    all_groups: Set[str] = set()
    for f in payload.faculty:
        for w in f.workload:
            for tg in dedupe_target_groups(w.target_groups):
                all_groups.add(tg)
                tg_hours[tg] = tg_hours.get(tg, 0) + w.hours

    for tg, hrs in tg_hours.items():
        if hrs > max_hrs:
            issues.append(Issue(
                severity="critical",
                constraint="Division Schedule Overload",
                entity=tg,
                message=(
                    f"Division '{tg}' is assigned {hrs} hrs/week but the week only has "
                    f"{max_hrs} teachable slots."
                ),
                fix_hint=(
                    f"Split '{tg}' into sub-divisions (e.g. '{tg}-1', '{tg}-2') "
                    f"or reduce its total workload by {hrs - max_hrs} hrs."
                ),
                tab_hint="workloads",
            ))

    for parent in all_groups:
        parent_hrs = tg_hours.get(parent, 0)
        if parent_hrs <= 0:
            continue
        for child in all_groups:
            if is_parent_child_group(parent, child):
                child_hrs = tg_hours.get(child, 0)
                if parent_hrs + child_hrs > max_hrs:
                    issues.append(Issue(
                        severity="critical",
                        constraint="Parent-Child Division Overload",
                        entity=f"{parent} + {child}",
                        message=(
                            f"Parent '{parent}' ({parent_hrs}h) and child '{child}' ({child_hrs}h) "
                            f"cannot overlap, requiring {parent_hrs + child_hrs}h in a {max_hrs}h week."
                        ),
                        fix_hint=f"Reduce combined workload for '{parent}' and '{child}' or add time slots.",
                        tab_hint="workloads",
                    ))
    return issues


def _check_lunch_coverage(
    days: List[str],
    slots: List[int],
    lunch_map: Dict[str, int],
) -> List[Issue]:
    issues: List[Issue] = []
    for day in days:
        lunch = get_lunch_for_day(lunch_map, day)
        if lunch is None:
            issues.append(Issue(
                severity="warning",
                constraint="Lunch Slot Coverage",
                entity=day,
                message=f"No lunch slot defined for '{day}'. Faculty may be scheduled without a break.",
                fix_hint=f"Add '{day}' to the lunch_slot map in Global Settings.",
                tab_hint="global",
            ))
    return issues


def _check_custom_rules(payload: GenerationPayload) -> List[Issue]:
    issues: List[Issue] = []
    phys_ids = {r.id for r in physical_rooms(payload.rooms_config.rooms)}
    for rule in getattr(payload.college_settings, "custom_rules", []):
        action = str(getattr(rule, "action_type", "")).upper()
        val = getattr(rule, "action_value", None)
        if action == "FORCE_ROOM":
            target = str(val or "").strip()
            if target and target not in phys_ids and target.upper() != "ONLINE":
                issues.append(Issue(
                    severity="warning",
                    constraint="Custom Rule Target Room",
                    entity=f"Rule {rule.id}",
                    message=f"FORCE_ROOM rule '{rule.id}' references unknown physical room '{target}'.",
                    fix_hint=f"Add room '{target}' or update rule '{rule.id}'.",
                    tab_hint="rooms",
                ))
        elif action == "FORCE_PIN":
            if not str(getattr(rule, "condition_value", "")).strip():
                issues.append(Issue(
                    severity="warning",
                    constraint="Custom Rule Condition",
                    entity=f"Rule {rule.id}",
                    message=f"FORCE_PIN rule '{rule.id}' has an empty condition_value and will be ignored.",
                    fix_hint="Provide a target workload_id in condition_value.",
                    tab_hint="global",
                ))
    return issues


# ── Public entry point ────────────────────────────────────────────────────────

def analyze(payload: GenerationPayload) -> Dict[str, Any]:
    """
    Run all checks and return a structured diagnosis dict suitable for
    JSON serialization in HTTP 422 and /api/v1/readiness responses.
    """
    days, slots = canonical_days_and_slots(
        payload.college_settings.days_active,
        payload.college_settings.time_slots,
    )
    lunch_map = build_lunch_map(payload.college_settings.lunch_slot)

    all_issues: List[Issue] = []
    all_issues += _check_no_rooms(payload)
    all_issues += _check_no_time_slots(days, slots, lunch_map)

    if days and slots and usable_week_slots(days, slots, lunch_map) > 0:
        all_issues += _check_demand_vs_capacity(payload, days, slots, lunch_map)
        all_issues += _check_workload_integrity(payload, days, slots, lunch_map)
        all_issues += _check_faculty_shift_vs_load(payload, days, slots, lunch_map)
        all_issues += _check_division_overload(payload, days, slots, lunch_map)

    all_issues += _check_tag_and_capacity_mismatches(payload)
    all_issues += _check_lunch_coverage(days, slots, lunch_map)
    all_issues += _check_custom_rules(payload)

    critical = [i for i in all_issues if i.severity == "critical"]
    warnings = [i for i in all_issues if i.severity == "warning"]

    def _fmt(i: Issue) -> Dict[str, str]:
        return {
            "constraint": i.constraint,
            "entity": i.entity,
            "message": i.message,
            "fix_hint": i.fix_hint,
            "tab_hint": i.tab_hint,
        }

    return {
        "total_issues": len(all_issues),
        "critical": [_fmt(i) for i in critical],
        "warnings": [_fmt(i) for i in warnings],
    }
