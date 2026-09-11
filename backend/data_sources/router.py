import io
import uuid
from typing import Annotated

from backend.auth.deps import get_current_player
from backend.core.database import get_session
from backend.data_sources.models import DataSource, DataSourcePublic, Game
from backend.data_sources.schemas import (
    ConnectSourceRequest,
    ConnectSourceResponse,
    ProfileResponse,
)
from backend.data_sources.service import sync_data_source
from backend.players.models import Player, PlayerPublic
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, status
from fastapi.responses import StreamingResponse
from sqlmodel import Session, col, select

router = APIRouter(prefix="/api/profile", tags=["profile"])


@router.get("", response_model=ProfileResponse)
def get_profile(
    player: Annotated[Player, Depends(get_current_player)],
    session: Annotated[Session, Depends(get_session)],
) -> ProfileResponse:
    sources = session.exec(select(DataSource).where(DataSource.player_id == player.id)).all()
    return ProfileResponse(
        player=PlayerPublic(
            id=player.id,
            email=player.email,
            created_at=player.created_at,
            onboarding_dismissed=player.onboarding_dismissed,
        ),
        data_sources=[
            DataSourcePublic(
                id=s.id,
                player_id=s.player_id,
                type=s.type,
                username=s.username,
                last_synced_at=s.last_synced_at,
            )
            for s in sources
        ],
    )


@router.post("/sources", response_model=ConnectSourceResponse)
def connect_source(
    req: ConnectSourceRequest,
    background_tasks: BackgroundTasks,
    player: Annotated[Player, Depends(get_current_player)],
    session: Annotated[Session, Depends(get_session)],
) -> ConnectSourceResponse:
    existing = session.exec(
        select(DataSource).where(
            DataSource.player_id == player.id,
            DataSource.type == req.type,
            DataSource.username == req.username,
        )
    ).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Data Source already connected",
        )

    ds = DataSource(
        player_id=player.id,
        type=req.type,
        username=req.username,
    )
    session.add(ds)
    session.commit()
    session.refresh(ds)

    background_tasks.add_task(sync_data_source, ds.id, player.id)
    return ConnectSourceResponse(
        data_source=DataSourcePublic(
            id=ds.id,
            player_id=ds.player_id,
            type=ds.type,
            username=ds.username,
            last_synced_at=ds.last_synced_at,
        ),
        status="importing",
    )


@router.delete("/sources/{source_id}")
def delete_source(
    source_id: uuid.UUID,
    player: Annotated[Player, Depends(get_current_player)],
    session: Annotated[Session, Depends(get_session)],
) -> dict[str, bool]:
    ds = session.get(DataSource, source_id)
    if not ds or ds.player_id != player.id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Data Source not found",
        )

    # Nullify data_source_id on games to preserve imported games
    games = session.exec(select(Game).where(Game.data_source_id == ds.id)).all()
    for g in games:
        g.data_source_id = None
        session.add(g)

    session.delete(ds)
    session.commit()
    return {"success": True}


@router.get("/export")
def export_games(
    player: Annotated[Player, Depends(get_current_player)],
    session: Annotated[Session, Depends(get_session)],
) -> StreamingResponse:
    games = session.exec(
        select(Game).where(Game.player_id == player.id).order_by(col(Game.played_at))
    ).all()
    content = "\n\n".join(g.pgn.strip() for g in games if g.pgn.strip()) + "\n"
    return StreamingResponse(
        io.StringIO(content),
        media_type="application/x-chess-pgn",
        headers={"Content-Disposition": 'attachment; filename="chessbud_games.pgn"'},
    )


@router.post("/dismiss-modal")
def dismiss_modal(
    player: Annotated[Player, Depends(get_current_player)],
    session: Annotated[Session, Depends(get_session)],
) -> dict[str, bool]:
    player.onboarding_dismissed = True
    session.add(player)
    session.commit()
    return {"success": True}
