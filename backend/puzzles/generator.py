from __future__ import annotations

import io
import json
from collections.abc import Sequence

import chess
import chess.pgn
from backend.data_sources.models import Game, PlayerColor
from backend.engine.search import evaluate_board_white_pov, search_best_move_and_eval
from backend.puzzles.models import TacticalPuzzle


def _eval_pov(board: chess.Board, color: chess.Color) -> int:
    raw = evaluate_board_white_pov(board)
    return raw if color == chess.WHITE else -raw


def _classify_motif(board_before: chess.Board, best_move: chess.Move) -> tuple[str, str]:
    board_after = board_before.copy(stack=False)
    board_after.push(best_move)
    if board_after.is_checkmate():
        return "Checkmate Missed", "Check if you had an immediate mating continuation."
    if board_after.is_check() and board_before.is_capture(best_move):
        return (
            "Forcing Capture & Check",
            "Look for a forcing capture with check to seize the initiative.",
        )
    if board_before.is_capture(best_move):
        return (
            "Missed Capture / Loose Piece",
            "Inspect undefended enemy pieces before playing quietly.",
        )
    if board_after.is_check():
        return (
            "Tactical Check",
            "Look for an intermediate check that disrupts Black's coordination.",
        )
    return (
        "Critical Tactical Turning Point",
        "Find the strongest move that converts or saves material.",
    )


def extract_puzzles_from_games(
    games: Sequence[Game],
    existing_fens: set[str],
    max_new: int = 8,
) -> list[TacticalPuzzle]:
    """Scan recent player games for tactical blunders / missed tactics and build puzzles."""
    created: list[TacticalPuzzle] = []

    for game in games[:15]:
        if len(created) >= max_new:
            break
        parsed = chess.pgn.read_game(io.StringIO(game.pgn))
        if not parsed:
            continue

        player_turn = chess.WHITE if game.player_color == PlayerColor.white else chess.BLACK
        board = parsed.board()
        moves = list(parsed.mainline_moves())[:70]

        for ply_idx, played_move in enumerate(moves):
            if len(created) >= max_new:
                break
            fen_before = board.fen()
            if board.turn == player_turn and ply_idx >= 8 and fen_before not in existing_fens:
                best_move, best_score = search_best_move_and_eval(
                    board, target_elo=1850, max_nodes=420, time_limit=0.03
                )
                played_san = board.san(played_move)
                best_san = board.san(best_move)
                if best_move != played_move:
                    board.push(played_move)
                    played_score = -search_best_move_and_eval(
                        board, target_elo=1700, max_nodes=240, time_limit=0.02
                    )[1] if not board.is_game_over() else _eval_pov(board, player_turn)
                    board.pop()

                    cp_swing = best_score - played_score
                    if cp_swing >= 190:
                        existing_fens.add(fen_before)
                        motif, hint_text = _classify_motif(board, best_move)

                        # Extend with forced reply + follow-up when forcing continuation exists
                        solution_seq: list[str] = [best_san]
                        sim = board.copy(stack=False)
                        sim.push(best_move)
                        if not sim.is_game_over():
                            opp_reply, _ = search_best_move_and_eval(
                                sim, target_elo=1700, max_nodes=240, time_limit=0.02
                            )
                            opp_san = sim.san(opp_reply)
                            sim.push(opp_reply)
                            if not sim.is_game_over():
                                next_mv, next_sc = search_best_move_and_eval(
                                    sim, target_elo=1850, max_nodes=240, time_limit=0.02
                                )
                                if next_sc >= 180 or sim.is_check():
                                    solution_seq.extend([opp_san, sim.san(next_mv)])

                        move_num = board.fullmove_number
                        rating = 1250 if cp_swing >= 450 else 1550
                        diff = "Intermediate" if rating < 1500 else "Advanced"
                        opening_lbl = game.opening_name or "Your Game"
                        created.append(
                            TacticalPuzzle(
                                player_id=game.player_id,
                                source_game_id=game.id,
                                title=f"{opening_lbl} (Move {move_num})",
                                motif=motif,
                                difficulty=diff,
                                rating=rating,
                                fen=fen_before,
                                solution_moves_json=json.dumps(solution_seq),
                                explanation=(
                                    f"In your game you played {played_san}, missing {best_san} "
                                    f"(+{cp_swing} cp swing)."
                                ),
                                hint_text=hint_text,
                                is_personal=True,
                            )
                        )
                        board.push(played_move)
                        continue

            board.push(played_move)

    return created
