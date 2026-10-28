import enum
import uuid
from datetime import UTC, datetime
from typing import Any

from sqlmodel import Field, SQLModel


class ScoutingPlatform(enum.StrEnum):
    chessdotcom = "chessdotcom"
    lichess = "lichess"


class ScoutingConfidence(enum.StrEnum):
    low = "low"
    moderate = "moderate"
    high = "high"


class ScoutingReport(SQLModel, table=True):
    __tablename__ = "scouting_reports"  # type: ignore[assignment]

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    player_id: uuid.UUID = Field(foreign_key="players.id", index=True)
    scouted_username: str = Field(index=True)
    scouted_platform: str = Field(index=True)
    report_data: str = Field(default="{}")
    confidence_score: str = Field(default=ScoutingConfidence.low)
    generated_at: datetime = Field(default_factory=lambda: datetime.now(UTC))
    expires_at: datetime = Field(...)


class CreateScoutingReportRequest(SQLModel):
    username: str
    platform: ScoutingPlatform


class CreateScoutingReportResponse(SQLModel):
    report_id: uuid.UUID


class RepertoireEntry(SQLModel):
    eco: str
    name: str
    frequency: int
    win_rate: float
    moves: list[str] = []


class RepertoireData(SQLModel):
    white: list[RepertoireEntry] = []
    black: list[RepertoireEntry] = []


class WeaknessItem(SQLModel):
    category: str
    title: str
    metric: str
    description: str
    focus_area: str


class HeadToHeadComparison(SQLModel):
    scouted_win_rate: float
    player_win_rate: float
    draw_rate: float = 0.0
    total_games: int = 0
    opening_overlap: list[str] = []
    summary: str = ""


class ScoutingReportDetail(SQLModel):
    scouted_username: str
    scouted_platform: str
    total_games: int
    confidence_score: str = "low"
    scouted_elo: int = 1500
    repertoire: RepertoireData
    weaknesses: list[WeaknessItem]
    head_to_head: HeadToHeadComparison
    matchup_summary: str


class ScoutingReportResponse(SQLModel):
    report_id: uuid.UUID
    confidence_score: str
    report: dict[str, Any]


class ScoutingReportSummary(SQLModel):
    report_id: uuid.UUID
    scouted_username: str
    scouted_platform: str
    confidence_score: str
    generated_at: datetime
    expires_at: datetime
