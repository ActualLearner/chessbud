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


class InsightsResponse(BaseModel):
    confidence_score: ConfidenceScore
    total_games: int
    strengths: list[InsightItem]
    weaknesses: list[InsightItem]
    suggestions: list[str]
