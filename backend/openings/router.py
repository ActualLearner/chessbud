from __future__ import annotations

from typing import Annotated

import chess
from backend.auth.deps import get_current_player
from backend.core.database import get_session
from backend.data_sources.models import Game
from backend.openings.schemas import OpeningTrapItem, OpeningTreeResponse
from backend.openings.theory import build_player_move_tree, get_curated_traps
from backend.players.models import Player
from fastapi import APIRouter, Depends
from sqlmodel import Session, select

router = APIRouter(prefix="/api/openings", tags=["openings"])


@router.get("/tree", response_model=OpeningTreeResponse)
def get_opening_tree(
    current_player: Annotated[Player, Depends(get_current_player)],
    session: Annotated[Session, Depends(get_session)],
    fen: str = chess.STARTING_FEN,
    color: str = "all",
) -> OpeningTreeResponse:
    games = session.exec(select(Game).where(Game.player_id == current_player.id)).all()
    return build_player_move_tree(games, fen=fen, color_filter=color)


@router.get("/traps", response_model=list[OpeningTrapItem])
def list_opening_traps() -> list[OpeningTrapItem]:
    return get_curated_traps()
