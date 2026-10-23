from __future__ import annotations

import io
import re
from collections import defaultdict
from collections.abc import Sequence

import chess
import chess.pgn
from backend.data_sources.models import Game, PlayerColor, game_is_loss, game_is_win
from backend.insights.schemas import PlayerHabitsSummary, TimeControlStatsItem

_TC_RE = re.compile(r'\[TimeControl\s+"([^"]+)"\]')


def classify_time_control(pgn_text: str) -> str:
    """Classify a game's time control category from its PGN [TimeControl] header."""
    m = _TC_RE.search(pgn_text)
    if not m:
        return "Standard"
    raw = m.group(1).strip()
    if raw in ("-", "?"):
        return "Standard"
    if "/" in raw:
        return "Daily"
    base_str = raw.split("+")[0]
    inc_str = raw.split("+")[1] if "+" in raw else "0"
    if not base_str.isdigit():
        return "Standard"
    base = int(base_str)
    inc = int(inc_str) if inc_str.isdigit() else 0
    estimated_total = base + 40 * inc
    if estimated_total < 180:
        return "Bullet"
    if estimated_total < 600:
        return "Blitz"
    if estimated_total < 1800:
        return "Rapid"
    return "Classical"


def compute_time_control_and_habits(
    games: Sequence[Game],
) -> tuple[list[TimeControlStatsItem], PlayerHabitsSummary]:
    """Compute win rates by time control plus castling, color split, and trap vulnerability."""
    if not games:
        return [], PlayerHabitsSummary()

    tc_buckets: dict[str, dict[str, int]] = defaultdict(
        lambda: {"games": 0, "wins": 0, "draws": 0, "losses": 0, "plies": 0}
    )

    white_games = 0
    white_wins = 0
    black_games = 0
    black_wins = 0
    castled_early_games = 0
    castled_early_wins = 0
    never_castled_games = 0
    never_castled_losses = 0
    total_moves_sum = 0
    quick_losses = 0
    castling_moves_list: list[int] = []

    for g in games:
        is_w = game_is_win(g.result, g.player_color)
        is_l = game_is_loss(g.result, g.player_color)
        tc = classify_time_control(g.pgn)

        tc_buckets[tc]["games"] += 1
        if is_w:
            tc_buckets[tc]["wins"] += 1
        elif is_l:
            tc_buckets[tc]["losses"] += 1
        else:
            tc_buckets[tc]["draws"] += 1

        if g.player_color == PlayerColor.white:
            white_games += 1
            if is_w:
                white_wins += 1
        else:
            black_games += 1
            if is_w:
                black_wins += 1

        parsed = chess.pgn.read_game(io.StringIO(g.pgn))
        if not parsed:
            continue

        board = parsed.board()
        player_turn = chess.WHITE if g.player_color == PlayerColor.white else chess.BLACK
        castle_move_num: int | None = None
        ply_count = 0

        for move in parsed.mainline_moves():
            ply_count += 1
            if board.turn == player_turn and castle_move_num is None and board.is_castling(move):
                castle_move_num = board.fullmove_number
            board.push(move)

        full_moves = (ply_count + 1) // 2
        total_moves_sum += full_moves
        tc_buckets[tc]["plies"] += full_moves

        if is_l and full_moves > 0 and full_moves <= 20:
            quick_losses += 1

        if castle_move_num is not None:
            castling_moves_list.append(castle_move_num)
            if castle_move_num <= 10:
                castled_early_games += 1
                if is_w:
                    castled_early_wins += 1
        elif full_moves >= 12:
            never_castled_games += 1
            if is_l:
                never_castled_losses += 1

    tc_items: list[TimeControlStatsItem] = []
    for tc_name, b in sorted(tc_buckets.items(), key=lambda x: x[1]["games"], reverse=True):
        cnt = b["games"]
        wr = round(((b["wins"] + 0.5 * b["draws"]) / cnt) * 100.0, 1) if cnt > 0 else 0.0
        avg_m = round(b["plies"] / cnt, 1) if cnt > 0 else 0.0
        tc_items.append(
            TimeControlStatsItem(
                category=tc_name,
                games=cnt,
                wins=b["wins"],
                draws=b["draws"],
                losses=b["losses"],
                win_rate=wr,
                avg_moves=avg_m,
            )
        )

    habits = PlayerHabitsSummary(
        white_win_rate=round((white_wins / white_games) * 100.0, 1) if white_games > 0 else 0.0,
        black_win_rate=round((black_wins / black_games) * 100.0, 1) if black_games > 0 else 0.0,
        avg_castle_move=(
            round(sum(castling_moves_list) / len(castling_moves_list), 1)
            if castling_moves_list
            else None
        ),
        castled_early_win_rate=(
            round((castled_early_wins / castled_early_games) * 100.0, 1)
            if castled_early_games > 0
            else None
        ),
        never_castled_loss_rate=(
            round((never_castled_losses / never_castled_games) * 100.0, 1)
            if never_castled_games > 0
            else None
        ),
        avg_game_moves=round(total_moves_sum / len(games), 1) if games else 0.0,
        quick_losses=quick_losses,
    )

    return tc_items, habits
