import enum
import uuid
from datetime import UTC, datetime

from sqlmodel import Field, SQLModel, UniqueConstraint


class DataSourceType(enum.StrEnum):
    chessdotcom = "chessdotcom"
    lichess = "lichess"
    chessbud = "chessbud"


class PlayerColor(enum.StrEnum):
    white = "white"
    black = "black"


class DataSourceBase(SQLModel):
    type: DataSourceType
    username: str


class DataSource(DataSourceBase, table=True):
    __tablename__ = "data_sources"  # type: ignore
    __table_args__ = (
        UniqueConstraint("player_id", "type", "username", name="uq_player_data_source"),
    )

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    player_id: uuid.UUID = Field(foreign_key="players.id", index=True)
    last_synced_at: datetime | None = Field(default=None)


class DataSourcePublic(DataSourceBase):
    id: uuid.UUID
    player_id: uuid.UUID
    last_synced_at: datetime | None = None


class Game(SQLModel, table=True):
    __tablename__ = "games"  # type: ignore

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    player_id: uuid.UUID = Field(foreign_key="players.id", index=True)
    data_source_id: uuid.UUID | None = Field(
        default=None, foreign_key="data_sources.id", index=True
    )
    external_id: str | None = Field(default=None, index=True)
    pgn: str
    result: str
    opening_eco: str | None = Field(default=None)
    opening_name: str | None = Field(default=None)
    player_color: PlayerColor
    played_at: datetime
    imported_at: datetime = Field(default_factory=lambda: datetime.now(UTC))


# ---------------------------------------------------------------------------
# Shared game result helpers — canonical source of truth for win/loss logic.
# Both insights.engine and scouting.service import from here to avoid drift.
# ---------------------------------------------------------------------------

#: Confidence tier thresholds (games). < LOW_THRESHOLD = Low; < HIGH_THRESHOLD = Moderate; else High.
CONFIDENCE_LOW_THRESHOLD: int = 20
CONFIDENCE_HIGH_THRESHOLD: int = 61  # exclusive upper bound for Moderate (i.e. <= 60)


def game_is_win(result: str, color: PlayerColor) -> bool:
    """Return True when the player holding *color* won the game."""
    win_results = {"1-0", "win"} if color == PlayerColor.white else {"0-1", "win"}
    return result.strip() in win_results


def game_is_loss(result: str, color: PlayerColor) -> bool:
    """Return True when the player holding *color* lost the game."""
    loss_results = {"0-1", "loss"} if color == PlayerColor.white else {"1-0", "loss"}
    return result.strip() in loss_results

