"""Pure-Python alpha-beta chess search and tapered piece-square evaluation.

Used as a fast, deterministic fallback engine whenever native Stockfish/Maia UCI
binaries are unavailable (such as serverless deployments) and for Director bias
candidate evaluation.
"""

from __future__ import annotations

import contextlib
import random
import time
from dataclasses import dataclass, field
from typing import Any, cast

import chess
import chess.polyglot

PIECE_VALUES: dict[chess.PieceType, int] = {
    chess.PAWN: 100,
    chess.KNIGHT: 320,
    chess.BISHOP: 330,
    chess.ROOK: 500,
    chess.QUEEN: 900,
    chess.KING: 20000,
}

# Piece-square tables indexed in White's perspective (rank 0 = rank 1, index sq // 8, sq % 8)
# Note: rank 7 is the 8th rank (opponent back rank).
_PAWN_MG = (
    0,  0,  0,  0,  0,  0,  0,  0,
    5, 10, 10,-20,-20, 10, 10,  5,
    5, -5,-10,  0,  0,-10, -5,  5,
    0,  0,  0, 22, 22,  0,  0,  0,
    5,  5, 10, 26, 26, 10,  5,  5,
   10, 10, 20, 30, 30, 20, 10, 10,
   50, 50, 50, 50, 50, 50, 50, 50,
    0,  0,  0,  0,  0,  0,  0,  0,
)

_PAWN_EG = (
    0,  0,  0,  0,  0,  0,  0,  0,
    0,  0,  0,  0,  0,  0,  0,  0,
   10, 10, 10, 10, 10, 10, 10, 10,
   20, 20, 20, 20, 20, 20, 20, 20,
   35, 35, 35, 35, 35, 35, 35, 35,
   55, 55, 55, 55, 55, 55, 55, 55,
   85, 85, 85, 85, 85, 85, 85, 85,
    0,  0,  0,  0,  0,  0,  0,  0,
)

_KNIGHT_PST = (
  -50,-40,-30,-30,-30,-30,-40,-50,
  -40,-20,  0,  5,  5,  0,-20,-40,
  -30,  5, 12, 16, 16, 12,  5,-30,
  -30,  0, 16, 22, 22, 16,  0,-30,
  -30,  5, 16, 22, 22, 16,  5,-30,
  -30,  0, 12, 16, 16, 12,  0,-30,
  -40,-20,  0,  0,  0,  0,-20,-40,
  -50,-40,-30,-30,-30,-30,-40,-50,
)

_BISHOP_PST = (
  -20,-10,-10,-10,-10,-10,-10,-20,
  -10,  5,  0,  0,  0,  0,  5,-10,
  -10, 10, 10, 12, 12, 10, 10,-10,
  -10,  0, 12, 15, 15, 12,  0,-10,
  -10,  5,  8, 15, 15,  8,  5,-10,
  -10,  0,  8, 10, 10,  8,  0,-10,
  -10,  0,  0,  0,  0,  0,  0,-10,
  -20,-10,-10,-10,-10,-10,-10,-20,
)

_ROOK_PST = (
    0,  0,  5, 10, 10,  5,  0,  0,
   -5,  0,  0,  0,  0,  0,  0, -5,
   -5,  0,  0,  0,  0,  0,  0, -5,
   -5,  0,  0,  0,  0,  0,  0, -5,
   -5,  0,  0,  0,  0,  0,  0, -5,
   -5,  0,  0,  0,  0,  0,  0, -5,
    8, 14, 14, 14, 14, 14, 14,  8,
    0,  0,  0,  5,  5,  0,  0,  0,
)

_QUEEN_PST = (
  -20,-10,-10, -5, -5,-10,-10,-20,
  -10,  0,  5,  0,  0,  0,  0,-10,
  -10,  5,  5,  5,  5,  5,  0,-10,
    0,  0,  5,  5,  5,  5,  0, -5,
   -5,  0,  5,  5,  5,  5,  0, -5,
  -10,  0,  5,  5,  5,  5,  0,-10,
  -10,  0,  0,  0,  0,  0,  0,-10,
  -20,-10,-10, -5, -5,-10,-10,-20,
)

_KING_MG = (
   20, 30, 10,  0,  0, 10, 30, 20,
   20, 20,  0,  0,  0,  0, 20, 20,
  -10,-20,-20,-20,-20,-20,-20,-10,
  -20,-30,-30,-40,-40,-30,-30,-20,
  -30,-40,-40,-50,-50,-40,-40,-30,
  -30,-40,-40,-50,-50,-40,-40,-30,
  -30,-40,-40,-50,-50,-40,-40,-30,
  -30,-40,-40,-50,-50,-40,-40,-30,
)

_KING_EG = (
  -50,-30,-30,-30,-30,-30,-30,-50,
  -30,-30,  0,  0,  0,  0,-30,-30,
  -30,-10, 20, 30, 30, 20,-10,-30,
  -30,-10, 30, 40, 40, 30,-10,-30,
  -30,-10, 30, 40, 40, 30,-10,-30,
  -30,-10, 20, 30, 30, 20,-10,-30,
  -30,-20,-10,  0,  0,-10,-20,-30,
  -50,-40,-30,-20,-20,-30,-40,-50,
)

_PHASE_WEIGHTS: dict[chess.PieceType, int] = {
    chess.KNIGHT: 1,
    chess.BISHOP: 1,
    chess.ROOK: 2,
    chess.QUEEN: 4,
}
_TOTAL_PHASE = 24
_EXACT = 0
_LOWER = 1
_UPPER = 2
_MATE_SCORE = 25000
_INF = 50000


@dataclass
class _TTEntry:
    depth: int
    flag: int
    score: int
    best_move: chess.Move | None


@dataclass
class _SearchState:
    start_time: float
    time_limit: float
    max_nodes: int
    nodes: int = 0
    aborted: bool = False
    tt: dict[int, _TTEntry] = field(default_factory=dict)
    killers: dict[int, list[chess.Move]] = field(default_factory=dict)


def _pst_index(sq: chess.Square, color: chess.Color) -> int:
    return int(sq) if color == chess.WHITE else int(chess.square_mirror(sq))


def _game_phase(board: chess.Board) -> int:
    phase = 0
    for pt, wt in _PHASE_WEIGHTS.items():
        phase += len(board.pieces(pt, chess.WHITE)) * wt
        phase += len(board.pieces(pt, chess.BLACK)) * wt
    return min(_TOTAL_PHASE, phase)


def _evaluate_pawn_structure(board: chess.Board, color: chess.Color) -> int:
    bonus = 0
    pawns = board.pieces(chess.PAWN, color)
    opp_pawns = board.pieces(chess.PAWN, not color)

    for file_idx in range(8):
        file_bb = chess.BB_FILES[file_idx]
        count = chess.popcount(int(pawns) & file_bb)
        if count > 1:
            bonus -= 14 * (count - 1)

    for sq in pawns:
        f = chess.square_file(sq)
        r = chess.square_rank(sq)
        adj_files = chess.BB_FILES[f]
        if f > 0:
            adj_files |= chess.BB_FILES[f - 1]
        if f < 7:
            adj_files |= chess.BB_FILES[f + 1]
        ahead_ranks = 0
        rank_iter = range(r + 1, 8) if color == chess.WHITE else range(0, r)
        for ar in rank_iter:
            ahead_ranks |= chess.BB_RANKS[ar]
        if (int(opp_pawns) & adj_files & ahead_ranks) == 0:
            advance = r if color == chess.WHITE else (7 - r)
            bonus += 15 + advance * 8
    return bonus


def _evaluate_rooks_and_bishops(board: chess.Board, color: chess.Color) -> int:
    bonus = 0
    if len(board.pieces(chess.BISHOP, color)) >= 2:
        bonus += 32
    own_pawns = int(board.pieces(chess.PAWN, color))
    all_pawns = own_pawns | int(board.pieces(chess.PAWN, not color))
    for r_sq in board.pieces(chess.ROOK, color):
        f_bb = chess.BB_FILES[chess.square_file(r_sq)]
        if (all_pawns & f_bb) == 0:
            bonus += 22
        elif (own_pawns & f_bb) == 0:
            bonus += 10
    return bonus


def evaluate_board_white_pov(board: chess.Board) -> int:
    """Compute static tapered middlegame/endgame evaluation from White's perspective (cp)."""
    if board.is_checkmate():
        return -_MATE_SCORE if board.turn == chess.WHITE else _MATE_SCORE
    if board.is_stalemate() or board.is_insufficient_material() or board.can_claim_fifty_moves():
        return 0

    phase = _game_phase(board)
    eg_weight = _TOTAL_PHASE - phase
    mg_score = 0
    eg_score = 0

    for sq in chess.SQUARES:
        piece = board.piece_at(sq)
        if piece is None:
            continue
        sign = 1 if piece.color == chess.WHITE else -1
        idx = _pst_index(sq, piece.color)
        pt = piece.piece_type
        base = PIECE_VALUES[pt] if pt != chess.KING else 0

        if pt == chess.PAWN:
            mg_score += sign * (base + _PAWN_MG[idx])
            eg_score += sign * (base + _PAWN_EG[idx])
        elif pt == chess.KNIGHT:
            mg_score += sign * (base + _KNIGHT_PST[idx])
            eg_score += sign * (base + _KNIGHT_PST[idx])
        elif pt == chess.BISHOP:
            mg_score += sign * (base + _BISHOP_PST[idx])
            eg_score += sign * (base + _BISHOP_PST[idx])
        elif pt == chess.ROOK:
            mg_score += sign * (base + _ROOK_PST[idx])
            eg_score += sign * (base + _ROOK_PST[idx])
        elif pt == chess.QUEEN:
            mg_score += sign * (base + _QUEEN_PST[idx])
            eg_score += sign * (base + _QUEEN_PST[idx])
        elif pt == chess.KING:
            mg_score += sign * _KING_MG[idx]
            eg_score += sign * _KING_EG[idx]

    tapered = (mg_score * phase + eg_score * eg_weight) // _TOTAL_PHASE
    positional = (
        _evaluate_pawn_structure(board, chess.WHITE)
        - _evaluate_pawn_structure(board, chess.BLACK)
        + _evaluate_rooks_and_bishops(board, chess.WHITE)
        - _evaluate_rooks_and_bishops(board, chess.BLACK)
    )
    return tapered + positional


def evaluate_board_for_side_to_move(board: chess.Board) -> int:
    raw = evaluate_board_white_pov(board)
    return raw if board.turn == chess.WHITE else -raw


def _score_move_for_ordering(
    board: chess.Board,
    move: chess.Move,
    tt_move: chess.Move | None,
    killers: list[chess.Move],
) -> int:
    if tt_move is not None and move == tt_move:
        return 1_000_000
    score = 0
    if board.is_capture(move):
        victim = board.piece_at(move.to_square)
        attacker = board.piece_at(move.from_square)
        v_val = PIECE_VALUES.get(victim.piece_type, 100) if victim else 100
        a_val = PIECE_VALUES.get(attacker.piece_type, 100) if attacker else 100
        score += 100_000 + v_val * 10 - a_val
    elif move in killers:
        score += 50_000
    if move.promotion:
        score += 90_000 + PIECE_VALUES.get(move.promotion, 0)
    if board.gives_check(move):
        score += 15_000
    if board.is_castling(move):
        score += 5_000
    return score


def _ordered_legal_moves(
    board: chess.Board,
    tt_move: chess.Move | None = None,
    killers: list[chess.Move] | None = None,
    captures_only: bool = False,
) -> list[chess.Move]:
    k_list = killers or []
    moves = [
        m
        for m in board.legal_moves
        if not captures_only or board.is_capture(m) or m.promotion is not None
    ]
    moves.sort(key=lambda m: _score_move_for_ordering(board, m, tt_move, k_list), reverse=True)
    return moves


def _check_budget(state: _SearchState) -> bool:
    state.nodes += 1
    if state.nodes >= state.max_nodes or (time.monotonic() - state.start_time) >= state.time_limit:
        state.aborted = True
    return state.aborted


def _quiesce(
    board: chess.Board,
    alpha: int,
    beta: int,
    q_depth: int,
    state: _SearchState,
) -> int:
    if _check_budget(state):
        return evaluate_board_for_side_to_move(board)

    if board.is_checkmate():
        return -_MATE_SCORE
    if board.is_stalemate() or board.is_insufficient_material():
        return 0

    stand_pat = evaluate_board_for_side_to_move(board)
    if q_depth <= 0:
        return stand_pat
    if stand_pat >= beta:
        return beta
    if stand_pat > alpha:
        alpha = stand_pat

    for move in _ordered_legal_moves(board, captures_only=True)[:12]:
        board.push(move)
        score = -_quiesce(board, -beta, -alpha, q_depth - 1, state)
        board.pop()
        if state.aborted:
            return alpha
        if score >= beta:
            return beta
        if score > alpha:
            alpha = score
    return alpha


def _negamax(
    board: chess.Board,
    depth: int,
    alpha: int,
    beta: int,
    ply: int,
    state: _SearchState,
) -> int:
    if _check_budget(state):
        return evaluate_board_for_side_to_move(board)

    if board.is_checkmate():
        return -(_MATE_SCORE - ply)
    if (
        board.is_stalemate()
        or board.is_insufficient_material()
        or board.can_claim_fifty_moves()
        or board.is_repetition(2)
    ):
        return 0

    if depth <= 0:
        return _quiesce(board, alpha, beta, 3, state)

    key = chess.polyglot.zobrist_hash(board)
    alpha_orig = alpha
    tt_entry = state.tt.get(key)
    tt_move: chess.Move | None = None
    if tt_entry is not None:
        tt_move = tt_entry.best_move
        if tt_entry.depth >= depth:
            if tt_entry.flag == _EXACT:
                return tt_entry.score
            if tt_entry.flag == _LOWER:
                alpha = max(alpha, tt_entry.score)
            elif tt_entry.flag == _UPPER:
                beta = min(beta, tt_entry.score)
            if alpha >= beta:
                return tt_entry.score

    killers = state.killers.get(ply, [])
    moves = _ordered_legal_moves(board, tt_move=tt_move, killers=killers)
    if not moves:
        return evaluate_board_for_side_to_move(board)

    best_score = -_INF
    best_move: chess.Move | None = None

    for move in moves:
        ext = 1 if (board.gives_check(move) and ply < 4) else 0
        board.push(move)
        score = -_negamax(board, depth - 1 + ext, -beta, -alpha, ply + 1, state)
        board.pop()

        if state.aborted:
            break

        if score > best_score:
            best_score = score
            best_move = move
        if best_score > alpha:
            alpha = best_score
        if alpha >= beta:
            if not board.is_capture(move):
                slot = state.killers.setdefault(ply, [])
                if move not in slot:
                    slot.insert(0, move)
                    del slot[2:]
            break

    if not state.aborted and len(state.tt) < 8192:
        if best_score <= alpha_orig:
            flag = _UPPER
        elif best_score >= beta:
            flag = _LOWER
        else:
            flag = _EXACT
        state.tt[key] = _TTEntry(depth=depth, flag=flag, score=best_score, best_move=best_move)

    return best_score if best_score > -_INF else evaluate_board_for_side_to_move(board)


def score_candidate_bias(
    board: chess.Board,
    move: chess.Move,
    pref_files: list[str],
    bias: dict[str, Any] | None,
) -> int:
    """Compute Director heuristic bonus for *move* given preferred files & stylistic directives."""
    center = {chess.D4, chess.E4, chess.D5, chess.E5}
    extended = {chess.C3, chess.D3, chess.E3, chess.F3, chess.C6, chess.D6, chess.E6, chess.F6}
    bonus = 0
    to_file = chess.FILE_NAMES[chess.square_file(move.to_square)]
    from_file = chess.FILE_NAMES[chess.square_file(move.from_square)]

    if pref_files:
        if to_file in pref_files:
            bonus += 70
        elif from_file in pref_files:
            bonus += 35

    style = str(bias.get("style", "")).lower() if bias else ""
    tactical_focus = bool(bias.get("tactical_focus")) if bias else False

    if style in ("aggressive", "tactical") or tactical_focus:
        if board.gives_check(move):
            bonus += 40
        if board.is_capture(move):
            bonus += 30
        moving = board.piece_at(move.from_square)
        if moving and moving.piece_type == chess.PAWN:
            rank = chess.square_rank(move.to_square)
            advance = rank if board.turn == chess.WHITE else (7 - rank)
            bonus += advance * 4
    elif style in ("solid", "positional"):
        if board.is_castling(move):
            bonus += 55
        if move.to_square in center:
            bonus += 30
        elif move.to_square in extended:
            bonus += 15
        if board.is_capture(move):
            bonus -= 10

    if bias and isinstance(bias.get("piece_square_bias"), dict):
        sq_name = chess.square_name(move.to_square)
        psq = cast(dict[str, object], bias["piece_square_bias"])
        raw_val = psq.get(sq_name)
        if isinstance(raw_val, (int, float)):
            bonus += int(raw_val)

    return bonus


def search_best_move_and_eval(
    board: chess.Board,
    target_elo: int = 1500,
    pref_files: list[str] | None = None,
    bias: dict[str, Any] | None = None,
    max_nodes: int = 1200,
    time_limit: float = 0.05,
) -> tuple[chess.Move, int]:
    """Run iterative-deepening Negamax + Quiescence search returning (best_move, cp_score)."""
    legal_moves = list(board.legal_moves)
    if not legal_moves:
        raise ValueError("No legal moves available")

    candidates = legal_moves
    if pref_files and not board.is_check():
        file_moves = [
            m
            for m in legal_moves
            if chess.FILE_NAMES[chess.square_file(m.to_square)] in pref_files
            or chess.FILE_NAMES[chess.square_file(m.from_square)] in pref_files
        ]
        if file_moves:
            candidates = file_moves

    target_depth = 1 if target_elo < 1150 else (2 if target_elo < 1750 else 3)
    state = _SearchState(start_time=time.monotonic(), time_limit=time_limit, max_nodes=max_nodes)
    last_scores: dict[chess.Move, int] = {}

    for depth in range(1, target_depth + 1):
        current_scores: dict[chess.Move, int] = {}
        ordered = sorted(
            candidates,
            key=lambda m: last_scores.get(m, _score_move_for_ordering(board, m, None, [])),
            reverse=True,
        )
        for move in ordered:
            board.push(move)
            score = -_negamax(board, depth - 1, -_INF, _INF, 1, state)
            board.pop()
            if state.aborted:
                break
            current_scores[move] = score
        if current_scores and not state.aborted:
            last_scores = current_scores
        if state.aborted:
            break

    if not last_scores:
        for move in candidates:
            board.push(move)
            last_scores[move] = -evaluate_board_for_side_to_move(board)
            board.pop()

    ranked: list[tuple[int, int, chess.Move]] = []
    for mv, engine_score in last_scores.items():
        bias_bonus = score_candidate_bias(board, mv, pref_files or [], bias)
        ranked.append((engine_score + bias_bonus, engine_score, mv))
    ranked.sort(key=lambda item: item[0], reverse=True)

    # Slight Elo-scaled controlled inaccuracy only at beginner settings
    if target_elo < 1050 and len(ranked) > 2:
        top_score = ranked[0][1]
        safe_pool = [r for r in ranked[:4] if top_score - r[1] <= 120]
        if safe_pool:
            pick = random.choice(safe_pool)
            return pick[2], pick[1]

    return ranked[0][2], ranked[0][1]


def select_opening_book_move(
    board: chess.Board,
    move_history: list[str] | None,
    bias: dict[str, Any] | None,
) -> str | None:
    if not bias:
        return None

    raw_variations = bias.get("opening_variations")
    if isinstance(raw_variations, list):
        ply_idx = (
            len(move_history)
            if move_history is not None
            else (board.fullmove_number - 1) * 2 + (0 if board.turn == chess.WHITE else 1)
        )
        matching: list[str] = []
        for raw_line in cast(list[object], raw_variations):
            if not isinstance(raw_line, list):
                continue
            line = [str(m) for m in cast(list[object], raw_line)]
            if move_history is not None:
                if len(line) > ply_idx and line[:ply_idx] == move_history:
                    matching.append(line[ply_idx])
            elif len(line) > ply_idx:
                matching.append(line[ply_idx])
        if matching:
            random.shuffle(matching)
            for cand_san in matching:
                with contextlib.suppress(Exception):
                    parsed = board.parse_san(cand_san)
                    if parsed in board.legal_moves:
                        return board.san(parsed)

    raw_book = bias.get("opening_book")
    if isinstance(raw_book, list) and raw_book:
        book_moves = [str(m) for m in cast(list[object], raw_book)]
        idx = len(move_history) // 2 if move_history is not None else (board.fullmove_number - 1)
        if 0 <= idx < len(book_moves):
            with contextlib.suppress(Exception):
                parsed_move = board.parse_san(book_moves[idx])
                if parsed_move in board.legal_moves:
                    return board.san(parsed_move)
    return None
