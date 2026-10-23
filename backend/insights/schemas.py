import enum

from pydantic import BaseModel


class ConfidenceScore(enum.StrEnum):
    Low = "Low"
    Moderate = "Moderate"
    High = "High"


class InsightItem(BaseModel):
    id: str
    category: str
    title: str
    description: str
    metric: str
    focus_area: str


class OpeningStatsItem(BaseModel):
    eco: str | None = None
    opening: str
    color: str
    games: int
    wins: int
    draws: int
    losses: int
    win_rate: float


class PhaseStatsItem(BaseModel):
    phase: str
    games: int
    wins: int
    losses: int
    draws: int
    win_rate: float


class EndgameSubtypeItem(BaseModel):
    subtype: str
    games: int
    wins: int
    win_rate: float


class TimeControlStatsItem(BaseModel):
    category: str
    games: int
    wins: int
    draws: int
    losses: int
    win_rate: float
    avg_moves: float


class PlayerHabitsSummary(BaseModel):
    white_win_rate: float = 0.0
    black_win_rate: float = 0.0
    avg_castle_move: float | None = None
    castled_early_win_rate: float | None = None
    never_castled_loss_rate: float | None = None
    avg_game_moves: float = 0.0
    quick_losses: int = 0


class InsightsResponse(BaseModel):
    confidence_score: ConfidenceScore
    total_games: int
    estimated_elo: int = 1500
    win_count: int = 0
    loss_count: int = 0
    draw_count: int = 0
    strengths: list[InsightItem]
    weaknesses: list[InsightItem]
    suggestions: list[str]
    opening_breakdown: list[OpeningStatsItem] = []
    phase_stats: list[PhaseStatsItem] = []
    endgame_subtypes: list[EndgameSubtypeItem] = []
    tactical_motifs: dict[str, int] = {}
    time_controls: list[TimeControlStatsItem] = []
    habits: PlayerHabitsSummary | None = None
