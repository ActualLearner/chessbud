from __future__ import annotations

import uuid
from datetime import UTC, date, datetime

from sqlmodel import Field, SQLModel


class StudyTask(SQLModel, table=True):
    __tablename__ = "study_tasks"  # type: ignore[assignment]

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    player_id: uuid.UUID = Field(foreign_key="players.id", index=True)
    day_index: int = 1
    task_type: str  # "puzzle" | "opening" | "sparring" | "endgame" | "analysis"
    title: str
    description: str
    focus_area: str
    target_route: str
    xp_reward: int = 50
    completed: bool = False
    completed_at: datetime | None = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(UTC))


class PlayerStudyProgress(SQLModel, table=True):
    __tablename__ = "player_study_progress"  # type: ignore[assignment]

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    player_id: uuid.UUID = Field(foreign_key="players.id", index=True, unique=True)
    total_xp: int = 0
    completed_tasks_count: int = 0
    streak_days: int = 0
    last_activity_day: date | None = None


class StudyTaskPublic(SQLModel):
    id: uuid.UUID
    day_index: int
    task_type: str
    title: str
    description: str
    focus_area: str
    target_route: str
    xp_reward: int
    completed: bool
    completed_at: datetime | None = None


class StudyPlanResponse(SQLModel):
    total_xp: int
    level: int
    xp_to_next_level: int
    streak_days: int
    completed_tasks_count: int
    completion_pct: float
    diagnostic_summary: str
    tasks: list[StudyTaskPublic]


class ToggleStudyTaskResponse(SQLModel):
    task: StudyTaskPublic
    total_xp: int
    level: int
    streak_days: int
    completion_pct: float
