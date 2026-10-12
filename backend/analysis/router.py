from __future__ import annotations

import contextlib
import io
from typing import Annotated

import chess
import chess.engine
import chess.pgn
from backend.auth.deps import get_current_player
from backend.engine.search import evaluate_board_white_pov, search_best_move_and_eval
from backend.engine.service import EvaluatedMove, engine_service, parse_score_cp
from backend.players.models import Player
from fastapi import APIRouter, Depends, HTTPException, status
from sqlmodel import SQLModel

router = APIRouter(prefix="/api/analysis", tags=["analysis"])


class EvaluateRequest(SQLModel):
    fen: str
    multipv: int = 3


class EngineCandidateLine(SQLModel):
    rank: int
    move_san: str
    uci: str
    pv_san: list[str]
    centipawns: int | None = None
    mate: int | None = None


class EvaluateResponse(SQLModel):
    fen: str
    turn: str
    centipawns: int | None = None
    mate: int | None = None
    best_move: str | None = None
    is_game_over: bool
    lines: list[EngineCandidateLine]


class AnalyzePgnRequest(SQLModel):
    pgn: str


class AnalyzedPgnMove(SQLModel):
    ply: int
    san: str
    fen_before: str
    fen_after: str
    centipawns: int | None = None
    mate: int | None = None
    best_move: str | None = None
    cp_loss: int
    classification: str


class AnalyzePgnResponse(SQLModel):
    white: str
    black: str
    event: str
    opening: str | None = None
    eco: str | None = None
    result: str
    initial_fen: str
    accuracy_white: float
    accuracy_black: float
    classification_counts: dict[str, int]
    moves: list[AnalyzedPgnMove]


@router.post("/evaluate", response_model=EvaluateResponse)
async def evaluate_fen_position(
    request: EvaluateRequest,
    _player: Annotated[Player, Depends(get_current_player)],
) -> EvaluateResponse:
    try:
        board = chess.Board(request.fen.strip())
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid FEN string",
        ) from exc

    k = max(1, min(request.multipv, 5))
    lines: list[EngineCandidateLine] = []

    if not board.is_game_over() and engine_service.stockfish_path:
        sf_engine: chess.engine.UciProtocol | None = None
        try:
            _, sf_engine = await chess.engine.popen_uci(engine_service.stockfish_path)
            legal_n = len(list(board.legal_moves))
            infos = await sf_engine.analyse(
                board,
                chess.engine.Limit(time=0.08, depth=10),
                multipv=min(k, max(1, legal_n)),
            )
            for idx, info in enumerate(infos, start=1):
                pv = info.get("pv")
                if not pv:
                    continue
                cp, mate = parse_score_cp(info.get("score"), chess.WHITE)
                sim = board.copy(stack=False)
                pv_sans: list[str] = []
                for m in pv[:5]:
                    pv_sans.append(sim.san(m))
                    sim.push(m)
                lines.append(
                    EngineCandidateLine(
                        rank=idx,
                        move_san=pv_sans[0],
                        uci=pv[0].uci(),
                        pv_san=pv_sans,
                        centipawns=cp,
                        mate=mate,
                    )
                )
        except Exception:
            lines = []
        finally:
            if sf_engine is not None:
                with contextlib.suppress(Exception):
                    await sf_engine.quit()

    if not lines and not board.is_game_over():
        scored: list[tuple[int, chess.Move, list[str]]] = []
        for mv in list(board.legal_moves)[:20]:
            sim = board.copy(stack=False)
            san = sim.san(mv)
            sim.push(mv)
            if sim.is_game_over():
                cp_white = evaluate_board_white_pov(sim)
                pv_tail: list[str] = []
            else:
                reply_mv, reply_pov = search_best_move_and_eval(
                    sim, target_elo=1750, max_nodes=240, time_limit=0.015
                )
                pv_tail = [sim.san(reply_mv)]
                cp_white = reply_pov if sim.turn == chess.WHITE else -reply_pov
            pov_key = cp_white if board.turn == chess.WHITE else -cp_white
            scored.append((pov_key, mv, [san, *pv_tail]))

        scored.sort(key=lambda item: item[0], reverse=True)
        for idx, (pov_key, mv, pv_sans) in enumerate(scored[:k], start=1):
            cp_white = pov_key if board.turn == chess.WHITE else -pov_key
            lines.append(
                EngineCandidateLine(
                    rank=idx,
                    move_san=pv_sans[0],
                    uci=mv.uci(),
                    pv_san=pv_sans,
                    centipawns=cp_white,
                    mate=None,
                )
            )

    top_cp = (
        lines[0].centipawns
        if lines
        else evaluate_board_white_pov(board)
    )
    top_mate = lines[0].mate if lines else None
    best_move = lines[0].move_san if lines else None

    return EvaluateResponse(
        fen=board.fen(),
        turn="white" if board.turn == chess.WHITE else "black",
        centipawns=top_cp,
        mate=top_mate,
        best_move=best_move,
        is_game_over=board.is_game_over(),
        lines=lines,
    )


@router.post("/pgn", response_model=AnalyzePgnResponse)
async def analyze_custom_pgn(
    request: AnalyzePgnRequest,
    _player: Annotated[Player, Depends(get_current_player)],
) -> AnalyzePgnResponse:
    game = chess.pgn.read_game(io.StringIO(request.pgn.strip()))
    if not game:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Could not parse PGN text",
        )

    evaluated: list[EvaluatedMove] = await engine_service.analyze_game_moves(request.pgn)
    white_losses = [m.cp_loss for idx, m in enumerate(evaluated) if idx % 2 == 0]
    black_losses = [m.cp_loss for idx, m in enumerate(evaluated) if idx % 2 == 1]

    def _acc(losses: list[int]) -> float:
        if not losses:
            return 100.0
        avg = sum(min(300, x) for x in losses) / len(losses)
        return round(max(0.0, 100.0 - avg * 0.35), 1)

    counts: dict[str, int] = {"best": 0, "good": 0, "inaccuracy": 0, "mistake": 0, "blunder": 0}
    for m in evaluated:
        counts[m.classification] = counts.get(m.classification, 0) + 1

    return AnalyzePgnResponse(
        white=str(game.headers.get("White", "White")),
        black=str(game.headers.get("Black", "Black")),
        event=str(game.headers.get("Event", "Custom Analysis")),
        opening=game.headers.get("Opening") or None,
        eco=game.headers.get("ECO") or None,
        result=str(game.headers.get("Result", "*")),
        initial_fen=game.board().fen(),
        accuracy_white=_acc(white_losses),
        accuracy_black=_acc(black_losses),
        classification_counts=counts,
        moves=[
            AnalyzedPgnMove(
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
