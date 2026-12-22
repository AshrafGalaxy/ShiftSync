from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, Field, field_validator, model_validator

from services.schedule_utils import RESERVED_ROOM_IDS, dedupe_target_groups, normalize_day

# --- Shared Enumerations / Logic ---

class SubjectType(str):
    THEORY = "Theory"
    LAB = "Lab"
    TUTORIAL = "Tutorial"


# --- Dynamic Custom Rules Engine ---

RuleField = Literal["subject", "faculty_id", "target_group", "target_groups", "workload_id", "type"]
RuleOperator = Literal["EQUALS", "CONTAINS"]
RuleAction = Literal["RESTRICT_TIME", "FORCE_ROOM", "FORCE_PIN"]


class CustomRule(BaseModel):
    id: str = Field(..., min_length=1, max_length=100)
    condition_field: RuleField = Field(..., description="e.g. 'subject', 'faculty_id', 'target_group'")
    condition_operator: RuleOperator = Field(..., description="'EQUALS', 'CONTAINS'")
    condition_value: str = Field(..., max_length=200)
    action_type: RuleAction = Field(..., description="'RESTRICT_TIME', 'FORCE_ROOM', or 'FORCE_PIN'")
    action_value: Any = Field(..., description="e.g. ['08:00', '09:00'] for morning only restrictions")

    @field_validator("condition_field", mode="before")
    @classmethod
    def normalise_field(cls, v: Any) -> str:
        return str(v).strip().lower()

    @field_validator("condition_operator", "action_type", mode="before")
    @classmethod
    def normalise_upper(cls, v: Any) -> str:
        return str(v).strip().upper()


class SolverPreferences(BaseModel):
    ghost_room_penalty: int = Field(100, ge=0, le=10_000)
    late_slot_penalty: int = Field(2, ge=0, le=10_000)
    idle_gap_penalty: int = Field(0, ge=0, le=10_000)
    prefer_period: Optional[Literal["morning", "afternoon"]] = None
    period_penalty: int = Field(2, ge=0, le=10_000)
    balance_daily_load_penalty: int = Field(0, ge=0, le=10_000)
    max_time_seconds: float = Field(30.0, gt=0, le=60.0)
    num_search_workers: int = Field(4, ge=1, le=8)
    random_seed: Optional[int] = Field(None, ge=0)


# --- College Global Settings ---

class CollegeSettings(BaseModel):
    days_active: List[str] = Field(..., max_length=7, description="e.g. ['Mon', 'Tue', 'Wed', 'Thu', 'Fri']")
    time_slots: List[int] = Field(..., max_length=24, description="Array of integer hours e.g. [8, 9, 10... 17]")
    lunch_slot: Dict[str, int] = Field(..., description="Map of day string to integer hour, e.g. {'Monday': 12, 'Tuesday': 13}")
    custom_rules: List[CustomRule] = Field(default_factory=list, max_length=200, description="Dynamic array of IF-THEN conditions")
    group_sizes: Dict[str, int] = Field(
        default_factory=dict,
        description="Optional map of target group name to student count for room capacity checks.",
    )
    max_continuous_lectures: Optional[int] = Field(
        None,
        ge=1,
        le=24,
        description="Optional institution-wide default for max continuous teaching hours.",
    )
    solver_preferences: SolverPreferences = Field(default_factory=SolverPreferences)

    @field_validator("group_sizes")
    @classmethod
    def validate_group_sizes(cls, v: Dict[str, int]) -> Dict[str, int]:
        for group, size in v.items():
            if isinstance(size, bool) or size < 0 or size > 10_000:
                raise ValueError(f"Invalid group size '{size}' for group '{group}'. Must be between 0 and 10000.")
        return v

    @field_validator("time_slots")
    @classmethod
    def validate_time_slots(cls, v: List[int]) -> List[int]:
        for slot in v:
            if isinstance(slot, bool) or slot < 0 or slot > 23:
                raise ValueError(f"Invalid time slot hour '{slot}'. Must be between 0 and 23.")
        return v

    @field_validator("days_active")
    @classmethod
    def check_unique_days(cls, v: List[str]) -> List[str]:
        seen = set()
        for day in v:
            norm = normalize_day(day)
            if not norm:
                raise ValueError("days_active cannot contain empty day names.")
            if norm in seen:
                raise ValueError(f"Duplicate active day '{day}' in days_active.")
            seen.add(norm)
        return v


# --- Specialized Infrastructure Setup ---

class Room(BaseModel):
    id: str = Field(..., min_length=1, max_length=100)
    type: str = Field(..., max_length=64, description="'Classroom', 'Laboratory', 'SeminarHall', etc.")
    capacity: int = Field(..., gt=0, le=5000)
    tags: List[str] = Field(default_factory=list, max_length=50, description="Array of capabilities e.g. ['Projector', 'Linux_Lab', 'Chemistry']")

    @field_validator("id")
    @classmethod
    def reject_reserved_room_id(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Room id cannot be empty.")
        if cleaned.upper() in RESERVED_ROOM_IDS:
            raise ValueError(f"Room id '{cleaned}' is reserved and cannot be used as a physical room.")
        return cleaned


class RoomsConfig(BaseModel):
    rooms: List[Room] = Field(..., max_length=500, description="Master list of all available infrastructure with specific tags")

    @field_validator("rooms")
    @classmethod
    def check_unique_rooms(cls, v: List[Room]) -> List[Room]:
        seen = set()
        for room in v:
            if room.id in seen:
                raise ValueError(f"Duplicate room id '{room.id}' in rooms_config.")
            seen.add(room.id)
        return v


# --- Faculty & Workload Mapping ---

class WorkloadItem(BaseModel):
    id: str = Field(..., min_length=1, max_length=100, description="Unique event ID to trace contiguous blocks easily")
    type: str = Field(..., max_length=32, description="'Theory', 'Lab', or 'Tutorial'")
    subject: str = Field(..., min_length=1, max_length=200, description="Subject code e.g. 'CS301'")
    target_groups: List[str] = Field(..., min_length=1, max_length=50, description="Array of targets (e.g. ['Div_A', 'Div_B'] for merged classes)")
    hours: int = Field(..., gt=0, le=100, description="Exact number of weekly hours required for this mapping")
    consecutive_hours: int = Field(1, ge=1, le=24, description="How many hours MUST be mapped side-by-side without interruptions")
    required_tags: List[str] = Field(default_factory=list, max_length=30, description="Array of tags the assigned room MUST possess")
    min_room_capacity: Optional[int] = Field(
        None,
        ge=1,
        le=5000,
        description="Optional minimum room seat capacity required for this workload.",
    )
    is_online: bool = Field(default=False, description="If true, bypasses physical room mapping")

    @field_validator("type", mode="before")
    @classmethod
    def normalise_workload_type(cls, v: Any) -> str:
        """Accept any casing variant of the 3 canonical types.
        Maps: practical / Practical / PRACTICAL / lab / LAB -> 'Lab'
              theory / THEORY -> 'Theory'
              tutorial / TUTORIAL -> 'Tutorial'
        Raises a clear ValueError for anything else.
        """
        mapping = {
            "theory": "Theory",
            "lab": "Lab",
            "practical": "Lab",   # legacy alias -> Lab
            "tutorial": "Tutorial",
        }
        normalised = mapping.get(str(v).strip().lower())
        if normalised is None:
            raise ValueError(
                f"Invalid class type '{v}'. Allowed values: Theory, Lab, Tutorial "
                f"(also accepts: practical as an alias for Lab)."
            )
        return normalised

    @field_validator("target_groups")
    @classmethod
    def clean_target_groups(cls, v: List[str]) -> List[str]:
        cleaned = dedupe_target_groups(v)
        if not cleaned:
            raise ValueError("target_groups must contain at least one non-empty group name.")
        return cleaned


class BlockedSlot(BaseModel):
    day: str = Field(..., min_length=1, max_length=20)
    time: int = Field(..., ge=0, le=23)


class FacultyConfig(BaseModel):
    id: str = Field(..., min_length=1, max_length=100)
    name: str = Field(..., min_length=1, max_length=200)
    shift: List[int] = Field(..., max_length=24, description="Array of valid integer hours this faculty is allowed to work")
    blocked_slots: List[BlockedSlot] = Field(default_factory=list, max_length=168, description="Handling visiting/part-time absences")
    max_load_hrs: int = Field(..., gt=0, le=168, description="The absolute total maximum contracted hours")
    max_continuous_hrs: int = Field(3, gt=0, le=24, description="Max continuous teaching hours before fatigue penalty")
    class_teacher_for: Optional[str] = Field(None, max_length=100, description="Division ID if this faculty is a class teacher")
    workload: List[WorkloadItem] = Field(default_factory=list, max_length=100)

    @field_validator("shift")
    @classmethod
    def validate_shift(cls, v: List[int]) -> List[int]:
        for hr in v:
            if isinstance(hr, bool) or hr < 0 or hr > 23:
                raise ValueError(f"Invalid shift hour '{hr}'. Must be between 0 and 23.")
        return sorted(set(v))

    @field_validator("workload")
    @classmethod
    def check_unique_workloads(cls, v: List[WorkloadItem]) -> List[WorkloadItem]:
        seen = set()
        for item in v:
            if item.id in seen:
                raise ValueError(f"Duplicate workload id '{item.id}' within faculty.")
            seen.add(item.id)
        return v

    @property
    def total_target_load(self) -> int:
        return sum(item.hours for item in self.workload)


# --- Typed Schedule Entry for Substitute Search ---

class ScheduleEntry(BaseModel):
    faculty_id: Optional[str] = None
    faculty_name: Optional[str] = None
    faculty: Optional[str] = None
    day: str
    time_slot: Optional[int] = None
    time: Optional[int] = None
    subject: Optional[str] = None
    room: Optional[str] = None
    targets: List[str] = Field(default_factory=list)


# --- Master Payload ---

class GenerationPayload(BaseModel):
    college_settings: CollegeSettings
    rooms_config: RoomsConfig
    faculty: List[FacultyConfig] = Field(..., max_length=500)
    active_schedule: List[Dict[str, Any]] = Field(
        default_factory=list,
        max_length=5000,
        description="Optional active schedule entries used by substitute search for clash filtering.",
    )

    @model_validator(mode="after")
    def check_unique_faculty_ids(self) -> "GenerationPayload":
        seen = set()
        for f in self.faculty:
            if f.id in seen:
                raise ValueError(f"Duplicate faculty id '{f.id}' in payload.")
            seen.add(f.id)
        return self
