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
