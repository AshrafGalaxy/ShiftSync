"""
Shared scheduling helpers used consistently by validator, diagnostics,
CP-SAT engine, and API routes.
"""
from typing import Any, Dict, Iterable, List, Optional, Set, Tuple

GHOST_ROOM_ID = "__GHOST_ROOM__"
GHOST_ROOM_DISPLAY = "TBD (Overflow)"
RESERVED_ROOM_IDS = frozenset({"ONLINE", GHOST_ROOM_ID})


def normalize_day(day: Any) -> str:
    """Canonical lowercase stripped day token."""
    return str(day or "").strip().lower()


def day_prefix_key(day: Any) -> str:
    """3-letter lowercase prefix so 'Mon' and 'Monday' match consistently."""
    norm = normalize_day(day)
    return norm[:3] if len(norm) >= 3 else norm


def is_physical_room(room: Any) -> bool:
    """Return True when room is a real assignable physical room (not ONLINE/ghost)."""
    room_id = str(getattr(room, "id", "")).strip().upper()
    return bool(room_id) and room_id not in RESERVED_ROOM_IDS


def physical_rooms(rooms: Iterable[Any]) -> List[Any]:
    return [r for r in rooms if is_physical_room(r)]


def build_lunch_map(lunch_slot: Optional[Dict[str, int]]) -> Dict[str, int]:
    """Map normalized day key -> lunch hour integer."""
    if not lunch_slot or not isinstance(lunch_slot, dict):
        return {}
    result: Dict[str, int] = {}
    for k, v in lunch_slot.items():
        if isinstance(v, bool):
            continue
        try:
            hr = int(v)
        except (TypeError, ValueError):
            continue
        norm = normalize_day(k)
        result[norm] = hr
        pref = day_prefix_key(k)
        result.setdefault(pref, hr)
    return result


def get_lunch_for_day(lunch_map: Dict[str, int], day: str) -> Optional[int]:
    norm = normalize_day(day)
    if norm in lunch_map:
        return lunch_map[norm]
    return lunch_map.get(day_prefix_key(day))


def canonical_days_and_slots(
    days_active: Iterable[str],
    time_slots: Iterable[int],
) -> Tuple[List[str], List[int]]:
    """Deduplicate days (preserving order, case-insensitive) and sort/dedup slots."""
    seen_days: Set[str] = set()
    days: List[str] = []
    for d in days_active:
        norm = normalize_day(d)
        if norm and norm not in seen_days:
            seen_days.add(norm)
            days.append(str(d).strip())
    slots = sorted({int(s) for s in time_slots if not isinstance(s, bool)})
    return days, slots


def usable_week_slots(
    days: Iterable[str],
    slots: Iterable[int],
    lunch_map: Dict[str, int],
) -> int:
    """Exact count of unique teachable (day, hour) slots after removing lunch."""
    slot_set = set(slots)
    total = 0
    for d in days:
        lunch = get_lunch_for_day(lunch_map, d)
        total += len(slot_set) - (1 if lunch in slot_set else 0)
    return max(0, total)


def faculty_blocked_set(faculty: Any) -> Set[Tuple[str, int]]:
    """Normalized (day_norm, hour) set of blocked slots for a faculty member."""
    blocked: Set[Tuple[str, int]] = set()
    for b in getattr(faculty, "blocked_slots", []) or []:
        t = getattr(b, "time", None)
        if isinstance(t, bool) or t is None:
            continue
        blocked.add((normalize_day(getattr(b, "day", "")), int(t)))
    return blocked


def faculty_available_slots(
    faculty: Any,
    days: Iterable[str],
    slots: Iterable[int],
    lunch_map: Dict[str, int],
) -> Set[Tuple[str, int]]:
    """Exact set of unique (day_norm, hour) slots a faculty member can teach."""
    shift_set = {int(h) for h in getattr(faculty, "shift", []) if not isinstance(h, bool)}
    global_slots = set(slots)
    valid_shift = shift_set & global_slots
    blocked = faculty_blocked_set(faculty)
    blocked_prefixes = {(day_prefix_key(bd), bt) for bd, bt in blocked}

    available: Set[Tuple[str, int]] = set()
    for d in days:
        d_norm = normalize_day(d)
        d_pref = day_prefix_key(d)
        lunch = get_lunch_for_day(lunch_map, d)
        for t in valid_shift:
            if t == lunch:
                continue
            if (d_norm, t) in blocked or (d_pref, t) in blocked_prefixes:
                continue
            available.add((d_norm, t))
    return available


def dedupe_target_groups(target_groups: Iterable[str]) -> List[str]:
    seen: Set[str] = set()
    result: List[str] = []
    for tg in target_groups:
        s = str(tg).strip()
        if s and s not in seen:
            seen.add(s)
            result.append(s)
    return result


def required_room_capacity(
    workload: Any,
    group_sizes: Optional[Dict[str, int]] = None,
) -> int:
    """Minimum seat capacity required for a workload (deduplicated target_groups)."""
    explicit = getattr(workload, "min_room_capacity", None)
    if explicit is not None:
        return max(0, int(explicit))
    sizes = group_sizes or {}
    return sum(
        max(0, int(sizes.get(tg, 0)))
        for tg in dedupe_target_groups(getattr(workload, "target_groups", []))
    )


def has_contiguous_block(
    slots: List[int],
    consec: int,
    lunch_hour: Optional[int] = None,
) -> bool:
    """True when sorted slots contain at least one unbroken block of length `consec`."""
    if consec <= 0:
        return False
    slot_set = {s for s in slots if s != lunch_hour}
    return any(
        all((s + off) in slot_set for off in range(consec))
        for s in slot_set
    )


def is_parent_child_group(parent: str, child: str) -> bool:
    """
    Delimiter- and boundary-aware parent-child group check.
    Matches 'SY-B' -> 'SY-B1', 'SY' -> 'SY-A', 'DIV-1' -> 'DIV-1-A',
    while rejecting 'DIV-1' -> 'DIV-10', 'CS1' -> 'CS10', and 'A' -> 'AB'.
    """
    p = parent.strip()
    c = child.strip()
    if not p or not c or p == c or len(c) <= len(p):
        return False
    if not c.lower().startswith(p.lower()):
        return False

    next_ch = c[len(p)]
    if next_ch in "-_ /.":
        return True
    # Letter -> digit boundary (e.g. 'SY-B' -> 'SY-B1', 'Div_A' -> 'Div_A1')
    if p[-1].isalpha() and next_ch.isdigit():
        return True
    # Digit -> letter boundary (e.g. 'DIV-1' -> 'DIV-1A', NOT 'DIV-10')
    if p[-1].isdigit() and next_ch.isalpha():
        return True
    return False
