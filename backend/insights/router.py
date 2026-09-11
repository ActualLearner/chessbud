import contextlib
import uuid
from typing import Annotated

from backend.auth.deps import get_current_player
from backend.core.database import get_session
from backend.data_sources.models import Game
from backend.director.service import DirectorService
from backend.insights.engine import compute_insights
from backend.insights.schemas import InsightsResponse
from backend.players.models import Player
from fastapi import APIRouter, Depends
from sqlmodel import Session, col, select

router = APIRouter(prefix="/api/profile/insights", tags=["insights"])
director_service = DirectorService()


@router.get("", response_model=InsightsResponse)
async def get_insights(
    player: Annotated[Player, Depends(get_current_player)],
    session: Annotated[Session, Depends(get_session)],
    sources: str | None = None,
) -> InsightsResponse:
    query = select(Game).where(Game.player_id == player.id)

    if sources:
        source_ids: list[uuid.UUID] = []
        for s in sources.split(","):
            s_clean = s.strip()
            if s_clean:
                with contextlib.suppress(ValueError):
                    source_ids.append(uuid.UUID(s_clean))
        if source_ids:
            query = query.where(col(Game.data_source_id).in_(source_ids))

    games = session.exec(query).all()
    confidence, strengths, weaknesses = compute_insights(games)

    suggestions = await director_service.generate_practice_suggestions(
        strengths=[s.title for s in strengths],
        weaknesses=[w.title for w in weaknesses],
    )

    return InsightsResponse(
        confidence_score=confidence,
        total_games=len(games),
        strengths=strengths,
        weaknesses=weaknesses,
        suggestions=suggestions,
    )
