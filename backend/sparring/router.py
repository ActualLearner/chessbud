import io
import uuid
from typing import Annotated, Any

import chess
import chess.pgn
from backend.auth.deps import get_current_player
from backend.core import database
from backend.core.database import get_session
from backend.data_sources.models import PlayerColor
from backend.director.service import director_service
from backend.engine.service import engine_service
from backend.players.models import Player
from backend.sparring.models import (
    CreateSparringSessionRequest,
    CreateSparringSessionResponse,
    SparringSession,
)
from backend.sparring.service import save_completed_game
from fastapi import APIRouter, Depends, HTTPException, WebSocket, WebSocketDisconnect, status
from sqlmodel import Session, select

router = APIRouter(prefix="/api/sparring", tags=["sparring"])
ws_router = APIRouter(tags=["sparring_ws"])


@router.post(
    "/sessions",
    response_model=CreateSparringSessionResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_sparring_session(
    request: CreateSparringSessionRequest,
    current_player: Annotated[Player, Depends(get_current_player)],
    session: Annotated[Session, Depends(get_session)],
) -> CreateSparringSessionResponse:
    sparring_session = SparringSession(
        player_id=current_player.id,
        mode=request.mode,
        relative_difficulty=request.relative_difficulty,
        pre_game_prompt=request.pre_game_prompt,
        mid_game_prompting_enabled=request.mid_game_prompting_enabled,
        player_color=request.player_color,
    )
    session.add(sparring_session)
    session.commit()
    session.refresh(sparring_session)

    # Trigger Director initial bias calculation
    await director_service.produce_initial_bias(
        mode=str(request.mode),
        pre_game_prompt=request.pre_game_prompt,
        player_rating=1500 + request.relative_difficulty,
    )

    return CreateSparringSessionResponse(session_id=sparring_session.id)


@router.get("/sessions/{session_id}", response_model=SparringSession)
def get_sparring_session(
    session_id: uuid.UUID,
    current_player: Annotated[Player, Depends(get_current_player)],
    session: Annotated[Session, Depends(get_session)],
) -> SparringSession:
    stmt = select(SparringSession).where(
        SparringSession.id == session_id,
        SparringSession.player_id == current_player.id,
    )
    res = session.exec(stmt).first()
    if not res:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Sparring session not found",
        )
    return res


@ws_router.websocket("/ws/sparring/{session_id}")
async def websocket_sparring(
    websocket: WebSocket,
    session_id: uuid.UUID,
) -> None:
    await websocket.accept()

    # We use database.engine dynamically so overridden engine in tests works
    with Session(database.engine) as db_session:
        stmt = select(SparringSession).where(SparringSession.id == session_id)
        sparring_session = db_session.exec(stmt).first()
        if not sparring_session:
            await websocket.send_json({"type": "error", "message": "Sparring session not found"})
            await websocket.close()
            return

        # Prepare board
        board = chess.Board()
        if sparring_session.pgn:
            pgn_game = chess.pgn.read_game(io.StringIO(sparring_session.pgn))
            if pgn_game:
                board = pgn_game.board()
                for m in pgn_game.mainline_moves():
                    board.push(m)

        bias = await director_service.produce_initial_bias(
            mode=str(sparring_session.mode),
            pre_game_prompt=sparring_session.pre_game_prompt,
            player_rating=1500 + sparring_session.relative_difficulty,
        )

        if sparring_session.result:
            await websocket.send_json(
                {
                    "type": "game_over",
                    "result": sparring_session.result,
                    "reason": "Game ended",
                }
            )
            return

        # Send initial state
        await websocket.send_json(
            {
                "type": "init",
                "fen": board.fen(),
                "turn": "white" if board.turn == chess.WHITE else "black",
            }
        )

        # If engine plays White and board is at start
        is_player_turn = (
            board.turn == chess.WHITE and sparring_session.player_color == PlayerColor.white
        ) or (board.turn == chess.BLACK and sparring_session.player_color == PlayerColor.black)

        if not is_player_turn and not board.is_game_over():
            target_elo = 1500 + sparring_session.relative_difficulty
            engine_san = await engine_service.get_move(
                board.fen(),
                target_elo=target_elo,
                bias=bias,
            )
            move = board.parse_san(engine_san)
            board.push(move)
            pgn_game = chess.pgn.Game.from_board(board)
            sparring_session.pgn = str(pgn_game)
            db_session.add(sparring_session)
            db_session.commit()
            await websocket.send_json(
                {
                    "type": "move",
                    "san": engine_san,
                    "fen": board.fen(),
                }
            )

        try:
            while True:
                data: dict[str, Any] = await websocket.receive_json()
                msg_type = data.get("type")

                if msg_type == "move":
                    san = data.get("san")
                    if not isinstance(san, str):
                        await websocket.send_json(
                            {
                                "type": "error",
                                "message": "Missing or invalid SAN move",
                            }
                        )
                        continue

                    try:
                        move = board.parse_san(san)
                    except ValueError:
                        await websocket.send_json(
                            {
                                "type": "error",
                                "message": f"Illegal move: {san}",
                            }
                        )
                        continue

                    board.push(move)
                    await websocket.send_json(
                        {
                            "type": "move",
                            "san": san,
                            "fen": board.fen(),
                        }
                    )

                    if board.is_game_over():
                        result = _get_game_result(board)
                        reason = _get_game_over_reason(board)
                        pgn_game = chess.pgn.Game.from_board(board)
                        pgn_game.headers["Result"] = result
                        save_completed_game(db_session, sparring_session, str(pgn_game), result)
                        await websocket.send_json(
                            {
                                "type": "game_over",
                                "result": result,
                                "reason": reason,
                            }
                        )
                        break

                    # Engine move
                    target_elo = 1500 + sparring_session.relative_difficulty
                    engine_san = await engine_service.get_move(
                        board.fen(),
                        target_elo=target_elo,
                        bias=bias,
                    )
                    engine_move = board.parse_san(engine_san)
                    board.push(engine_move)
                    await websocket.send_json(
                        {
                            "type": "move",
                            "san": engine_san,
                            "fen": board.fen(),
                        }
                    )

                    if board.is_game_over():
                        result = _get_game_result(board)
                        reason = _get_game_over_reason(board)
                        pgn_game = chess.pgn.Game.from_board(board)
                        pgn_game.headers["Result"] = result
                        save_completed_game(db_session, sparring_session, str(pgn_game), result)
                        await websocket.send_json(
                            {
                                "type": "game_over",
                                "result": result,
                                "reason": reason,
                            }
                        )
                        break
                    else:
                        pgn_game = chess.pgn.Game.from_board(board)
                        sparring_session.pgn = str(pgn_game)
                        db_session.add(sparring_session)
                        db_session.commit()

                elif msg_type == "resign":
                    result = "0-1" if sparring_session.player_color == PlayerColor.white else "1-0"
                    pgn_game = chess.pgn.Game.from_board(board)
                    pgn_game.headers["Result"] = result
                    save_completed_game(db_session, sparring_session, str(pgn_game), result)
                    await websocket.send_json(
                        {
                            "type": "game_over",
                            "result": result,
                            "reason": "Resignation",
                        }
                    )
                    break

                else:
                    await websocket.send_json(
                        {
                            "type": "error",
                            "message": f"Unknown message type: {msg_type}",
                        }
                    )

        except WebSocketDisconnect:
            pass


def _get_game_result(board: chess.Board) -> str:
    if board.is_checkmate():
        return "0-1" if board.turn == chess.WHITE else "1-0"
    return "1/2-1/2"


def _get_game_over_reason(board: chess.Board) -> str:
    if board.is_checkmate():
        return "Checkmate"
    if board.is_stalemate():
        return "Stalemate"
    if board.is_insufficient_material():
        return "Insufficient Material"
    if board.is_seventyfive_moves() or board.is_fivefold_repetition():
        return "Draw rule"
    return "Draw"
