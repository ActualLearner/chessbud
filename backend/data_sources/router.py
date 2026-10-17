import io
import uuid
from typing import Annotated

import chess.pgn
from backend.auth.deps import get_current_player
from backend.core.database import get_session
from backend.core.openings import resolve_opening_label
from backend.data_sources.models import (
    DataSource,
    DataSourcePublic,
    Game,
    estimate_player_elo,
)
from backend.data_sources.schemas import (
    ConnectSourceRequest,
    ConnectSourceResponse,
    EvaluatedMoveSchema,
    GameAnalysisResponse,
    GameDetailResponse,
    GameSummary,
    ProfileResponse,
)
from backend.data_sources.service import sync_data_source
from backend.engine.service import engine_service
from backend.insights.engine import detect_tactical_motifs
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
    games = session.exec(select(Game).where(Game.player_id == player.id)).all()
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
        estimated_elo=estimate_player_elo(games),
        total_games=len(games),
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


@router.post("/sources/{source_id}/sync", response_model=ConnectSourceResponse)
def resync_source(
    source_id: uuid.UUID,
    background_tasks: BackgroundTasks,
    player: Annotated[Player, Depends(get_current_player)],
    session: Annotated[Session, Depends(get_session)],
) -> ConnectSourceResponse:
    ds = session.get(DataSource, source_id)
    if not ds or ds.player_id != player.id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Data Source not found",
        )
    ds.last_synced_at = None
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


@router.get("/games", response_model=list[GameSummary])
def list_games(
    player: Annotated[Player, Depends(get_current_player)],
    session: Annotated[Session, Depends(get_session)],
    limit: int = 30,
) -> list[GameSummary]:
    games = session.exec(
        select(Game)
        .where(Game.player_id == player.id)
        .order_by(col(Game.played_at).desc())
        .limit(max(1, min(limit, 100)))
    ).all()
    sources = session.exec(select(DataSource).where(DataSource.player_id == player.id)).all()
    source_types = {s.id: str(s.type) for s in sources}

    summaries: list[GameSummary] = []
    for g in games:
        parsed = chess.pgn.read_game(io.StringIO(g.pgn))
        plies = sum(1 for _ in parsed.mainline_moves()) if parsed else 0
        src_type = source_types.get(g.data_source_id, "chessbud") if g.data_source_id else "archive"
        summaries.append(
            GameSummary(
                id=g.id,
                source_type=src_type,
                opening_eco=g.opening_eco,
                opening_name=resolve_opening_label(g.opening_name, g.opening_eco),
                player_color=g.player_color,
                player_elo=g.player_elo,
                result=g.result,
                played_at=g.played_at,
                move_count=(plies + 1) // 2,
            )
        )
    return summaries


@router.get("/games/{game_id}", response_model=GameDetailResponse)
def get_game_detail(
    game_id: uuid.UUID,
    player: Annotated[Player, Depends(get_current_player)],
    session: Annotated[Session, Depends(get_session)],
) -> GameDetailResponse:
    g = session.get(Game, game_id)
    if not g or g.player_id != player.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Game not found")

    parsed = chess.pgn.read_game(io.StringIO(g.pgn))
    moves_san: list[str] = []
    if parsed:
        board = parsed.board()
        for m in parsed.mainline_moves():
            moves_san.append(board.san(m))
            board.push(m)

    motifs = detect_tactical_motifs(g.pgn, g.player_color)
    src_type = "chessbud"
    if g.data_source_id:
        ds = session.get(DataSource, g.data_source_id)
        if ds:
            src_type = str(ds.type)

    return GameDetailResponse(
        id=g.id,
        source_type=src_type,
        opening_eco=g.opening_eco,
        opening_name=resolve_opening_label(g.opening_name, g.opening_eco),
        player_color=g.player_color,
        player_elo=g.player_elo,
        result=g.result,
        played_at=g.played_at,
        move_count=(len(moves_san) + 1) // 2,
        pgn=g.pgn,
        moves=moves_san,
        tactical_motifs=motifs,
    )


@router.get("/games/{game_id}/analysis", response_model=GameAnalysisResponse)
async def analyze_game(
    game_id: uuid.UUID,
    player: Annotated[Player, Depends(get_current_player)],
    session: Annotated[Session, Depends(get_session)],
) -> GameAnalysisResponse:
    g = session.get(Game, game_id)
    if not g or g.player_id != player.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Game not found")

    evaluated = await engine_service.analyze_game_moves(g.pgn)
    white_losses = [m.cp_loss for idx, m in enumerate(evaluated) if idx % 2 == 0]
    black_losses = [m.cp_loss for idx, m in enumerate(evaluated) if idx % 2 == 1]

    def _acc(losses: list[int]) -> float:
        if not losses:
            return 100.0
        avg_loss = sum(min(300, x) for x in losses) / len(losses)
        return round(max(0.0, 100.0 - avg_loss * 0.35), 1)

    return GameAnalysisResponse(
        game_id=g.id,
        accuracy_white=_acc(white_losses),
        accuracy_black=_acc(black_losses),
        moves=[
            EvaluatedMoveSchema(
                ply=m.ply,
                san=m.san,
                fen_before=m.fen_before,
                fen_after=m.fen_after,
                centipawns=m.centipawns,
                mate=m.mate,
                best_move=m.best_move,
                cp_loss=m.cp_loss,
                classification=m.classification,
            )
            for m in evaluated
        ],
    )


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
