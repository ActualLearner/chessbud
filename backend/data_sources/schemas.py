import uuid
from datetime import datetime

from backend.data_sources.models import DataSourcePublic, DataSourceType, PlayerColor
from backend.players.models import PlayerPublic
from pydantic import BaseModel


class ConnectSourceRequest(BaseModel):
    type: DataSourceType
    username: str


class ConnectSourceResponse(BaseModel):
    data_source: DataSourcePublic
    status: str = "importing"


class ProfileResponse(BaseModel):
    player: PlayerPublic
    data_sources: list[DataSourcePublic]
    estimated_elo: int = 1500
    total_games: int = 0


class GameSummary(BaseModel):
    id: uuid.UUID
    source_type: str
    opening_eco: str | None = None
    opening_name: str | None = None
    player_color: PlayerColor
    player_elo: int | None = None
    result: str
    played_at: datetime
    move_count: int = 0


class GameDetailResponse(GameSummary):
    pgn: str
    moves: list[str]
    tactical_motifs: dict[str, int] = {}


class EvaluatedMoveSchema(BaseModel):
    ply: int
    san: str
    fen_before: str
    fen_after: str
    centipawns: int | None = None
    mate: int | None = None
    best_move: str | None = None
    cp_loss: int = 0
    classification: str = "good"


class GameAnalysisResponse(BaseModel):
    game_id: uuid.UUID
    accuracy_white: float
    accuracy_black: float
    moves: list[EvaluatedMoveSchema]
