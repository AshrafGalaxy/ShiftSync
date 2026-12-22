from typing import Dict, List, Set, Tuple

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
    usable_week_slots,
)


def validate_input_payload(payload: GenerationPayload) -> Tuple[bool, List[str]]:
    """
    Runs pre-generation math checks before the OR-Tools solver runs.
    Returns (is_valid, list_of_error_messages).
    """
    errors: List[str] = []

    days, slots = canonical_days_and_slots(
        payload.college_settings.days_active,
        payload.college_settings.time_slots,
    )
    lunch_map = build_lunch_map(getattr(payload.college_settings, "lunch_slot", {}))

    if not days:
        errors.append("Data Error: No active days are configured in college_settings.days_active.")
    if not slots:
        errors.append("Data Error: No time slots are configured in college_settings.time_slots.")

    # Unique physical rooms (excludes ONLINE and ghost sentinel)
    phys_rooms = physical_rooms(payload.rooms_config.rooms)
    total_physical_room_count = len(phys_rooms)
    max_target_hours = usable_week_slots(days, slots, lunch_map)

    if days and slots and max_target_hours <= 0:
        errors.append(
            "Data Error: All configured time slots are blocked by lunch breaks; "
            "there are 0 teachable hours in the week."
        )

    # 0. Data Integrity: positive consecutive_hours, divisibility, contiguous block fit
    for faculty in payload.faculty:
        for w in faculty.workload:
            hrs = int(getattr(w, "hours", 1))
            consec = int(getattr(w, "consecutive_hours", 1))
            if consec <= 0:
                errors.append(
                    f"Data Error: {faculty.name}'s workload '{w.subject}' has invalid "
                    f"consecutive_hours={consec}. Must be at least 1."
                )
                continue
            if hrs % consec != 0:
                errors.append(
                    f"Data Error: {faculty.name}'s workload '{w.subject}' has weekly_hours={hrs} which is "
                    f"NOT divisible by consecutive_hours={consec}. "
                    f"Please fix your CSV/Form: e.g. set weekly_hours to {consec * (hrs // consec + 1)} or consecutive_hours to 1."
                )
                continue
            if days and slots and max_target_hours > 0:
                fits_any_day = any(
                    has_contiguous_block(slots, consec, get_lunch_for_day(lunch_map, d))
                    for d in days
                )
                if not fits_any_day:
                    errors.append(
                        f"Data Error: {faculty.name}'s workload '{w.subject}' requires "
                        f"{consec} consecutive hour(s), which cannot fit into the configured time_slots."
                    )

    # 1. Faculty shift vs. load & contract cap (exact unique slot math)
    for faculty in payload.faculty:
        load = sum(int(getattr(w, "hours", 0)) for w in faculty.workload)
        if load > faculty.max_load_hrs:
            errors.append(
                f"Validation Failed: {faculty.name} ({faculty.id}) has a target workload of {load} hours, "
                f"which exceeds their maximum contractual limit of {faculty.max_load_hrs} hours."
            )

        avail_slots = faculty_available_slots(faculty, days, slots, lunch_map)
        max_possible_weekly_hrs = len(avail_slots)

        if load > max_possible_weekly_hrs:
            unique_blocked = {
                (normalize_day(b.day), int(b.time)) for b in faculty.blocked_slots
            }
            errors.append(
                f"Validation Failed: {faculty.name} ({faculty.id}) has {load} hrs of classes, "
                f"but after removing Lunch and {len(unique_blocked)} Blocked Slot(s), "
                f"they are only physically present for {max_possible_weekly_hrs} hrs."
            )

    # 2. Capacity Check (Pigeonhole Principle — physical rooms only)
    total_requested_class_hours = sum(
        int(getattr(w, "hours", 0))
        for faculty in payload.faculty
        for w in faculty.workload
        if not getattr(w, "is_online", False)
    )
    total_available_room_hours = total_physical_room_count * max_target_hours

    if total_requested_class_hours > total_available_room_hours:
        errors.append(
            f"Validation Failed: The total college workload requires {total_requested_class_hours} simultaneous hours, "
            f"but the {total_physical_room_count} available physical rooms can only support {total_available_room_hours} total hours."
        )

    # 3. Target Group Capacity Check (deduplicated target_groups + parent/child check)
    target_group_hours: Dict[str, int] = {}
    all_groups: Set[str] = set()
    for faculty in payload.faculty:
        for w in faculty.workload:
            for tg in dedupe_target_groups(w.target_groups):
                all_groups.add(tg)
                target_group_hours[tg] = target_group_hours.get(tg, 0) + int(getattr(w, "hours", 0))

    if max_target_hours > 0:
        for tg, hrs in target_group_hours.items():
            if hrs > max_target_hours:
                errors.append(
                    f"Validation Failed: Target Group '{tg}' is assigned {hrs} hours of classes, "
                    f"but there are only {max_target_hours} physical hours in the college week! "
                    f"Please ensure you split your batch into smaller divisions (e.g. 'SY-A' and 'SY-B') in your CSV Upload."
                )

        # Parent + individual child combined hours cannot exceed max_target_hours
        for parent in all_groups:
            parent_hrs = target_group_hours.get(parent, 0)
            if parent_hrs <= 0:
                continue
            for child in all_groups:
                if is_parent_child_group(parent, child):
                    combined = parent_hrs + target_group_hours.get(child, 0)
                    if combined > max_target_hours:
                        errors.append(
                            f"Validation Failed: Parent group '{parent}' ({parent_hrs}h) and child group "
                            f"'{child}' ({target_group_hours.get(child, 0)}h) require {combined} non-overlapping hours, "
                            f"exceeding the {max_target_hours} available hours in the week."
                        )

    return len(errors) == 0, errors
