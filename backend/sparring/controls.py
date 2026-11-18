"""Game-control rules for live sparring sessions: takebacks and draw offers.

These functions work on a ``chess.Board`` with its move stack intact and do no
I/O, so the HTTP and WebSocket handlers can share them and they can be tested
without a database.
"""

from dataclasses import dataclass

import chess
from backend.data_sources.models import PlayerColor
from backend.engine.search import search_best_move_and_eval

# A draw offer is only considered after this many plies, so the engine does not
# agree to a draw in the opening.
DRAW_MIN_PLIES = 30
# The engine accepts in a balanced position (|eval| within this many centipawns)...
DRAW_BALANCED_MARGIN_CP = 50
# ...or at any point once it is clearly worse.
DRAW_LOSING_THRESHOLD_CP = -150


def _player_color(color: PlayerColor) -> chess.Color:
    return chess.WHITE if color == PlayerColor.white else chess.BLACK


@dataclass(frozen=True)
class TakebackOutcome:
    ok: bool
    undone: list[str]
    reason: str | None = None


def take_back_last_move(board: chess.Board, player_color: PlayerColor) -> TakebackOutcome:
    """Undo the player's last move, plus the engine's reply if it was played.

    The board is left with the player to move. When the player has not moved yet
    (or the game is over) nothing changes and ``ok`` is False.
    """
    if board.is_game_over():
        return TakebackOutcome(ok=False, undone=[], reason="game_over")

    me = _player_color(player_color)
    # Find how many plies to pop: everything after (and including) the player's
    # most recent move.
    stack = board.move_stack
    plies_to_pop = 0
    probe = board.copy()
    found_player_move = False
    for _ in range(len(stack)):
        mover = not probe.turn  # side that made the last move
        probe.pop()
        plies_to_pop += 1
        if mover == me:
            found_player_move = True
            break
    if not found_player_move:
        return TakebackOutcome(ok=False, undone=[], reason="nothing_to_take_back")

    undone: list[str] = []
    for _ in range(plies_to_pop):
        move = board.pop()
        undone.append(board.san(move))
    undone.reverse()
    return TakebackOutcome(ok=True, undone=undone)


@dataclass(frozen=True)
class DrawDecision:
    accepted: bool
    engine_eval_cp: int
    reason: str


def evaluate_draw_offer(
    board: chess.Board,
    player_color: PlayerColor,
    target_elo: int = 1500,
) -> DrawDecision:
    """Decide whether the engine accepts the player's draw offer."""
    if board.can_claim_draw() or board.is_insufficient_material():
        return DrawDecision(accepted=True, engine_eval_cp=0, reason="claimable_draw")

    if not any(board.legal_moves):
        return DrawDecision(accepted=False, engine_eval_cp=0, reason="no_legal_moves")

    _, score_for_side_to_move = search_best_move_and_eval(
        board, target_elo=max(target_elo, 1800), max_nodes=4000, time_limit=0.15
    )
    engine_is_to_move = board.turn != _player_color(player_color)
    engine_eval = score_for_side_to_move if engine_is_to_move else -score_for_side_to_move

    if engine_eval <= DRAW_LOSING_THRESHOLD_CP:
        return DrawDecision(accepted=True, engine_eval_cp=engine_eval, reason="engine_worse")
    if board.ply() < DRAW_MIN_PLIES:
        return DrawDecision(accepted=False, engine_eval_cp=engine_eval, reason="too_early")
    if abs(engine_eval) <= DRAW_BALANCED_MARGIN_CP:
        return DrawDecision(accepted=True, engine_eval_cp=engine_eval, reason="balanced")
    return DrawDecision(accepted=False, engine_eval_cp=engine_eval, reason="engine_better")
