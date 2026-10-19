from __future__ import annotations

import json
import uuid
from typing import Annotated, cast

import chess
from backend.auth.deps import get_current_player
from backend.core.database import get_session
from backend.data_sources.models import Game
from backend.players.models import Player
from backend.puzzles.catalog import CURATED_PUZZLES
from backend.puzzles.generator import extract_puzzles_from_games
from backend.puzzles.models import (
    GeneratePuzzlesResponse,
    PuzzleAttempt,
    PuzzleAttemptRequest,
    PuzzleAttemptResponse,
    PuzzlePublic,
    PuzzleStatsResponse,
    TacticalPuzzle,
)
from fastapi import APIRouter, Depends, HTTPException, status
from sqlmodel import Session, col, select

router = APIRouter(prefix="/api/puzzles", tags=["puzzles"])


def _seed_curated_if_needed(session: Session, player_id: uuid.UUID) -> None:
    existing = session.exec(
        select(TacticalPuzzle).where(TacticalPuzzle.player_id == player_id).limit(1)
    ).first()
    if existing:
        return
    for tmpl in CURATED_PUZZLES:
        session.add(
            TacticalPuzzle(
                player_id=player_id,
                title=tmpl.title,
                motif=tmpl.motif,
                difficulty=tmpl.difficulty,
                rating=tmpl.rating,
                fen=tmpl.fen,
                solution_moves_json=json.dumps(tmpl.solution_moves),
                hint_text=tmpl.hint_text,
                explanation=tmpl.explanation,
                is_personal=False,
            )
        )
    session.commit()


def _parse_solution(puzzle: TacticalPuzzle) -> list[str]:
    try:
        raw = json.loads(puzzle.solution_moves_json)
        return [str(m) for m in cast(list[object], raw)] if isinstance(raw, list) else []
    except Exception:
        return []


def _compute_tactical_rating(
    attempts: list[PuzzleAttempt], puzzle_ratings: dict[uuid.UUID, int]
) -> int:
    rating = 1200
    for att in sorted(attempts, key=lambda a: a.attempted_at):
        p_rating = puzzle_ratings.get(att.puzzle_id, 1400)
        expected = 1.0 / (1.0 + 10.0 ** ((p_rating - rating) / 400.0))
        actual = 1.0 if att.solved else 0.0
        rating = max(400, min(2800, round(rating + 32.0 * (actual - expected))))
    return rating


def _to_public(puzzle: TacticalPuzzle, solved_ids: set[uuid.UUID]) -> PuzzlePublic:
    sol = _parse_solution(puzzle)
    return PuzzlePublic(
        id=puzzle.id,
        source_game_id=puzzle.source_game_id,
        title=puzzle.title,
        motif=puzzle.motif,
        difficulty=puzzle.difficulty,
        rating=puzzle.rating,
        fen=puzzle.fen,
        solution_length=len(sol),
        hint_text=puzzle.hint_text,
        explanation=puzzle.explanation,
        is_personal=puzzle.is_personal,
        attempts_count=puzzle.attempts_count,
        solved_count=puzzle.solved_count,
        solved_by_player=puzzle.id in solved_ids,
    )


@router.get("", response_model=PuzzleStatsResponse)
def list_puzzles(
    current_player: Annotated[Player, Depends(get_current_player)],
    session: Annotated[Session, Depends(get_session)],
) -> PuzzleStatsResponse:
    _seed_curated_if_needed(session, current_player.id)
    puzzles = list(
        session.exec(
            select(TacticalPuzzle)
            .where(TacticalPuzzle.player_id == current_player.id)
            .order_by(col(TacticalPuzzle.is_personal).desc(), col(TacticalPuzzle.rating))
        ).all()
    )
    attempts = list(
        session.exec(
            select(PuzzleAttempt).where(PuzzleAttempt.player_id == current_player.id)
        ).all()
    )
    solved_ids = {a.puzzle_id for a in attempts if a.solved}
    ratings_map = {p.id: p.rating for p in puzzles}
    tactical_rating = _compute_tactical_rating(attempts, ratings_map)
    personal_count = sum(1 for p in puzzles if p.is_personal)

    return PuzzleStatsResponse(
        tactical_rating=tactical_rating,
        total_solved=len(solved_ids),
        total_attempts=len(attempts),
        personal_puzzles=personal_count,
        puzzles=[_to_public(p, solved_ids) for p in puzzles],
    )


@router.post("/generate", response_model=GeneratePuzzlesResponse)
def generate_personal_puzzles(
    current_player: Annotated[Player, Depends(get_current_player)],
    session: Annotated[Session, Depends(get_session)],
) -> GeneratePuzzlesResponse:
    _seed_curated_if_needed(session, current_player.id)
    existing = session.exec(
        select(TacticalPuzzle).where(TacticalPuzzle.player_id == current_player.id)
    ).all()
    existing_fens = {p.fen for p in existing}

    games = session.exec(
        select(Game)
        .where(Game.player_id == current_player.id)
        .order_by(col(Game.played_at).desc())
        .limit(15)
    ).all()

    new_puzzles = extract_puzzles_from_games(games, existing_fens, max_new=6)
    for p in new_puzzles:
        session.add(p)
    session.commit()
    for p in new_puzzles:
        session.refresh(p)

    return GeneratePuzzlesResponse(
        created_count=len(new_puzzles),
        puzzles=[_to_public(p, set()) for p in new_puzzles],
    )


def _latest_rating_for_player(
    session: Session, player_id: uuid.UUID, ratings_map: dict[uuid.UUID, int]
) -> int:
    attempts = list(
        session.exec(
            select(PuzzleAttempt).where(PuzzleAttempt.player_id == player_id)
        ).all()
    )
    return _compute_tactical_rating(attempts, ratings_map)


@router.post("/{puzzle_id}/attempt", response_model=PuzzleAttemptResponse)
def submit_puzzle_attempt(
    puzzle_id: uuid.UUID,
    request: PuzzleAttemptRequest,
    current_player: Annotated[Player, Depends(get_current_player)],
    session: Annotated[Session, Depends(get_session)],
) -> PuzzleAttemptResponse:
    puzzle = session.get(TacticalPuzzle, puzzle_id)
    if not puzzle or puzzle.player_id != current_player.id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Puzzle not found",
        )

    solution = _parse_solution(puzzle)
    if not solution or not request.moves:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Moves are required to evaluate puzzle attempt",
        )

    board = chess.Board(puzzle.fen)
    try:
        for san in request.moves:
            board.push_san(san)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Illegal move in sequence: {exc}",
        ) from exc

    all_puzzles = session.exec(
        select(TacticalPuzzle).where(TacticalPuzzle.player_id == current_player.id)
    ).all()
    ratings_map = {p.id: p.rating for p in all_puzzles}

    idx = len(request.moves) - 1
    matches_prefix = idx < len(solution) and request.moves == solution[: len(request.moves)]
    is_instant_mate = board.is_checkmate()

    if is_instant_mate or (matches_prefix and len(request.moves) == len(solution)):
        puzzle.attempts_count += 1
        puzzle.solved_count += 1
        session.add(puzzle)
        session.add(
            PuzzleAttempt(
                player_id=current_player.id,
                puzzle_id=puzzle.id,
                solved=True,
                moves_played_json=json.dumps(request.moves),
            )
        )
        session.commit()
        return PuzzleAttemptResponse(
            status="solved",
            correct=True,
            explanation=puzzle.explanation,
            tactical_rating=_latest_rating_for_player(session, current_player.id, ratings_map),
        )

    if matches_prefix and len(request.moves) < len(solution):
        next_reply = solution[len(request.moves)]
        if len(request.moves) + 1 == len(solution):
            puzzle.attempts_count += 1
            puzzle.solved_count += 1
            session.add(puzzle)
            session.add(
                PuzzleAttempt(
                    player_id=current_player.id,
                    puzzle_id=puzzle.id,
                    solved=True,
                    moves_played_json=json.dumps([*request.moves, next_reply]),
                )
            )
            session.commit()
            return PuzzleAttemptResponse(
                status="solved",
                correct=True,
                next_move=next_reply,
                explanation=puzzle.explanation,
                tactical_rating=_latest_rating_for_player(session, current_player.id, ratings_map),
            )

        return PuzzleAttemptResponse(
            status="continue",
            correct=True,
            next_move=next_reply,
            tactical_rating=_latest_rating_for_player(session, current_player.id, ratings_map),
        )

    puzzle.attempts_count += 1
    session.add(puzzle)
    session.add(
        PuzzleAttempt(
            player_id=current_player.id,
            puzzle_id=puzzle.id,
            solved=False,
            moves_played_json=json.dumps(request.moves),
        )
    )
    session.commit()
    return PuzzleAttemptResponse(
        status="wrong_move",
        correct=False,
        explanation=puzzle.hint_text,
        tactical_rating=_latest_rating_for_player(session, current_player.id, ratings_map),
    )
