import enum
import uuid
from collections.abc import Sequence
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
    __tablename__ = "data_sources"  # type: ignore[assignment]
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
    __tablename__ = "games"  # type: ignore[assignment]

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
    player_elo: int | None = Field(default=None)
    played_at: datetime
    imported_at: datetime = Field(default_factory=lambda: datetime.now(UTC))


# ---------------------------------------------------------------------------
# Shared game result helpers — canonical source of truth for win/loss logic.
# Both insights.engine and scouting.service import from here to avoid drift.
# ---------------------------------------------------------------------------

#: Confidence tier thresholds (games): < 20 Low, < 61 Moderate, else High.
CONFIDENCE_LOW_THRESHOLD: int = 20
CONFIDENCE_HIGH_THRESHOLD: int = 61


def game_is_win(result: str, color: PlayerColor) -> bool:
    """Return True when the player holding *color* won the game."""
    win_results = {"1-0", "win"} if color == PlayerColor.white else {"0-1", "win"}
    return result.strip() in win_results


def game_is_loss(result: str, color: PlayerColor) -> bool:
    """Return True when the player holding *color* lost the game."""
    loss_results = {"0-1", "loss"} if color == PlayerColor.white else {"1-0", "loss"}
    return result.strip() in loss_results


def _extract_elo_from_pgn_text(pgn_text: str, color: PlayerColor) -> int | None:
    tag = "WhiteElo" if color == PlayerColor.white else "BlackElo"
    marker = f'[{tag} "'
    idx = pgn_text.find(marker)
    if idx == -1:
        return None
    start = idx + len(marker)
    end = pgn_text.find('"', start)
    if end == -1:
        return None
    raw = pgn_text[start:end].strip()
    if raw.isdigit():
        val = int(raw)
        return val if 200 <= val <= 3500 else None
    return None


def estimate_player_elo(games: Sequence[Game], default_elo: int = 1500) -> int:
    """Estimate player's current Elo from most recent rated games."""
    elos: list[int] = []
    for g in sorted(games, key=lambda x: x.played_at, reverse=True):
        elo = g.player_elo if g.player_elo is not None else _extract_elo_from_pgn_text(
            g.pgn, g.player_color
        )
        if elo is not None and 200 <= elo <= 3500:
            elos.append(elo)
            if len(elos) >= 20:
                break
    if not elos:
        return default_elo
    return round(sum(elos) / len(elos))
