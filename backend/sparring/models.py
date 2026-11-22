import enum
import uuid
from datetime import UTC, datetime

from backend.data_sources.models import PlayerColor
from sqlmodel import Field, SQLModel


class SparringMode(enum.StrEnum):
    freeform = "freeform"
    opening_drill = "opening_drill"
    weakness_targeting = "weakness_targeting"
    strength_testing = "strength_testing"
    opponent_informed = "opponent_informed"


class SparringSessionBase(SQLModel):
    mode: SparringMode = Field(default=SparringMode.freeform)
    focus_area: str | None = Field(default=None)
    relative_difficulty: int = Field(default=0)
    pre_game_prompt: str | None = Field(default=None)
    mid_game_prompting_enabled: bool = Field(default=True)
    player_color: PlayerColor = Field(default=PlayerColor.white)
    scouting_report_id: uuid.UUID | None = Field(default=None)
    opponent_submode: str | None = Field(default=None)
    scouted_username: str | None = Field(default=None)
    initial_fen: str | None = Field(default=None)


class SparringSession(SparringSessionBase, table=True):
    __tablename__ = "sparring_sessions"  # type: ignore[assignment]

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    player_id: uuid.UUID = Field(foreign_key="players.id", index=True)
    pgn: str | None = Field(default=None)
    result: str | None = Field(default=None)
    opening_eco: str | None = Field(default=None)
    opening_name: str | None = Field(default=None)
    opening_pgn: str | None = Field(default=None)
    director_bias: str | None = Field(default=None)
    created_at: datetime = Field(default_factory=lambda: datetime.now(UTC))
    ended_at: datetime | None = Field(default=None)


class OpeningDrillInfo(SQLModel):
    eco: str
    name: str
    pgn: str
    category: str = "Standard"
    is_branch: bool = False
    variations: list[list[str]] = Field(default_factory=list)
    description: str = ""


class SparringSessionSummary(SQLModel):
    id: uuid.UUID
    mode: SparringMode
    focus_area: str | None = None
    relative_difficulty: int
    player_color: PlayerColor
    scouted_username: str | None = None
    opening_eco: str | None = None
    opening_name: str | None = None
    result: str | None = None
    move_count: int = 0
    current_fen: str | None = None
    created_at: datetime
    ended_at: datetime | None = None


class SparringActionRequest(SQLModel):
    type: str
    san: str | None = None
    text: str | None = None
    tier: int | None = None
    current_ply_tier: int = 0


class SparringActionResponse(SQLModel):
    events: list[dict[str, object]]


class CreateSparringSessionRequest(SparringSessionBase):
    opening: OpeningDrillInfo | None = None


class RematchRequest(SQLModel):
    swap_colors: bool = False


class CreateSparringSessionResponse(SQLModel):
    session_id: uuid.UUID
    director_bias: dict[str, object] | None = None


class HintEvent(SQLModel, table=True):
    __tablename__ = "hint_events"  # type: ignore[assignment]

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    session_id: uuid.UUID = Field(foreign_key="sparring_sessions.id", index=True)
    ply: int = Field(default=0)
    tier: int = Field(default=1)
    created_at: datetime = Field(default_factory=lambda: datetime.now(UTC))
