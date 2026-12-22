from pydantic import BaseModel, Field, field_validator
from typing import List, Optional, Union, Dict, Any, Literal

# --- Shared Enumerations / Logic ---

class SubjectType(str):
    THEORY = "Theory"
    LAB = "Lab"
    TUTORIAL = "Tutorial"

# --- Dynamic Custom Rules Engine ---

class CustomRule(BaseModel):
    id: str
    condition_field: str = Field(..., description="e.g. 'subject', 'faculty_id', 'target_group'")
    condition_operator: str = Field(..., description="'EQUALS', 'CONTAINS'")
    condition_value: str = Field(...)
    action_type: str = Field(..., description="e.g. 'RESTRICT_TIME', 'FORCE_ROOM'")
    action_value: Any = Field(..., description="e.g. ['08:00', '09:00'] for morning only restrictions")

class SolverPreferences(BaseModel):
    ghost_room_penalty: int = Field(100, ge=0)
    late_slot_penalty: int = Field(2, ge=0)
    idle_gap_penalty: int = Field(0, ge=0)
    prefer_period: Optional[Literal["morning", "afternoon"]] = None
    period_penalty: int = Field(2, ge=0)
    balance_daily_load_penalty: int = Field(0, ge=0)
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
    solver_preferences: SolverPreferences = Field(default_factory=SolverPreferences)

# --- Specialized Infrastructure Setup ---

class Room(BaseModel):
    id: str = Field(..., max_length=100)
    type: str = Field(..., max_length=64, description="'Classroom', 'Laboratory', 'SeminarHall', etc.")
    capacity: int = Field(..., gt=0, le=5000)
    tags: List[str] = Field(default_factory=list, max_length=50, description="Array of capabilities e.g. ['Projector', 'Linux_Lab', 'Chemistry']")

class RoomsConfig(BaseModel):
    rooms: List[Room] = Field(..., max_length=500, description="Master list of all available infrastructure with specific tags")

# --- Faculty & Workload Mapping ---

class WorkloadItem(BaseModel):
    id: str = Field(..., max_length=100, description="Unique event ID to trace contiguous blocks easily")
    type: str = Field(..., max_length=32, description="'Theory', 'Lab', or 'Tutorial'")
    subject: str = Field(..., max_length=200, description="Subject code e.g. 'CS301'")
    target_groups: List[str] = Field(..., max_length=50, description="Array of targets (e.g. ['Div_A', 'Div_B'] for merged classes)")
    hours: int = Field(..., gt=0, le=100, description="Exact number of weekly hours required for this mapping")
    consecutive_hours: int = Field(1, description="How many hours MUST be mapped side-by-side without interruptions")
    required_tags: List[str] = Field(default_factory=list, max_length=30, description="Array of tags the assigned room MUST possess")
    min_room_capacity: Optional[int] = Field(
        None,
        ge=1,
        description="Optional minimum room seat capacity required for this workload.",
    )
    is_online: bool = Field(default=False, description="If true, bypasses physical room mapping")

    @field_validator("type", mode="before")
    @classmethod
    def normalise_workload_type(cls, v: str) -> str:
        """Accept any casing variant of the 3 canonical types.
        Maps: practical / Practical / PRACTICAL / lab / LAB → 'Lab'
              theory / THEORY → 'Theory'
              tutorial / TUTORIAL → 'Tutorial'
        Raises a clear ValueError for anything else.
        """
        mapping = {
            "theory": "Theory",
            "lab": "Lab",
            "practical": "Lab",   # legacy alias → Lab
            "tutorial": "Tutorial",
        }
        normalised = mapping.get(str(v).strip().lower())
        if normalised is None:
            raise ValueError(
                f"Invalid class type '{v}'. Allowed values: Theory, Lab, Tutorial "
                f"(also accepts: practical as an alias for Lab)."
            )
        return normalised

class BlockedSlot(BaseModel):
    day: str
    time: int

class FacultyConfig(BaseModel):
    id: str = Field(..., max_length=100)
    name: str = Field(..., max_length=200)
    shift: List[int] = Field(..., max_length=24, description="Array of valid integer hours this faculty is allowed to work")
    blocked_slots: List[BlockedSlot] = Field(default_factory=list, max_length=168, description="Handling visiting/part-time absences")
    max_load_hrs: int = Field(..., gt=0, le=168, description="The absolute total maximum contracted hours")
    max_continuous_hrs: int = Field(3, gt=0, le=24, description="Max continuous teaching hours before fatigue penalty")
    class_teacher_for: Optional[str] = Field(None, max_length=100, description="Division ID if this faculty is a class teacher")
    workload: List[WorkloadItem] = Field(default_factory=list, max_length=100)

    @property
    def total_target_load(self) -> int:
        return sum(item.hours for item in self.workload)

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
