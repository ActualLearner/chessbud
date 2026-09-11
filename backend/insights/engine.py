import io
import uuid
from collections import defaultdict
from collections.abc import Sequence

import chess.pgn
from backend.data_sources.models import Game, PlayerColor
from backend.insights.schemas import ConfidenceScore, InsightItem


def calculate_confidence(total_games: int) -> ConfidenceScore:
    if total_games < 20:
        return ConfidenceScore.Low
    if total_games <= 60:
        return ConfidenceScore.Moderate
    return ConfidenceScore.High


def is_player_win(game: Game) -> bool:
    if game.player_color == PlayerColor.white:
        return game.result.strip() in ["1-0", "win"]
    return game.result.strip() in ["0-1", "win"]


def is_player_loss(game: Game) -> bool:
    if game.player_color == PlayerColor.white:
        return game.result.strip() in ["0-1", "loss"]
    return game.result.strip() in ["1-0", "loss"]


def compute_insights(
    games: Sequence[Game],
) -> tuple[ConfidenceScore, list[InsightItem], list[InsightItem]]:
    total = len(games)
    confidence = calculate_confidence(total)
    if total == 0:
        return confidence, [], []

    strengths: list[InsightItem] = []
    weaknesses: list[InsightItem] = []

    # 1. Opening Win Rates by (ECO, Name, Color)
    opening_stats: dict[str, dict[str, int]] = defaultdict(
        lambda: {"total": 0, "wins": 0, "losses": 0, "draws": 0}
    )

    endgame_games = 0
    endgame_wins = 0
    endgame_losses = 0

    lost_on_time = 0
    won_on_time = 0
    piece_drop_losses = 0
    piece_safety_wins = 0
    back_rank_losses = 0
    back_rank_wins = 0

    for g in games:
        op_key = g.opening_name or g.opening_eco or "General Opening"
        full_key = f"{op_key} ({g.player_color.value.capitalize()})"
        opening_stats[full_key]["total"] += 1

        win = is_player_win(g)
        loss = is_player_loss(g)
        if win:
            opening_stats[full_key]["wins"] += 1
        elif loss:
            opening_stats[full_key]["losses"] += 1
        else:
            opening_stats[full_key]["draws"] += 1

        # Check PGN details
        try:
            parsed_game = chess.pgn.read_game(io.StringIO(g.pgn))
            if parsed_game:
                term = str(parsed_game.headers.get("Termination", "")).lower()
                if "time" in term:
                    if loss:
                        lost_on_time += 1
                    elif win:
                        won_on_time += 1

                moves_count = sum(1 for _ in parsed_game.mainline())
                if moves_count >= 50:  # 25+ full moves
                    endgame_games += 1
                    if win:
                        endgame_wins += 1
                    elif loss:
                        endgame_losses += 1

                # Check back-rank or tactical motif markers
                pgn_lower = g.pgn.lower()
                if "back rank" in pgn_lower or "#" in pgn_lower:
                    moves_list = list(parsed_game.mainline_moves())
                    last_move = moves_list[-1] if moves_list else None
                    if last_move:
                        to_rank = chess.square_rank(last_move.to_square)
                        if (to_rank in [0, 7]) and "#" in pgn_lower:
                            if loss:
                                back_rank_losses += 1
                            elif win:
                                back_rank_wins += 1

                is_drop_loss = loss and "resigned" in term and moves_count < 30
                if "blunder" in pgn_lower or "drop" in pgn_lower or is_drop_loss:
                    piece_drop_losses += 1
                elif win and moves_count >= 20:
                    piece_safety_wins += 1
        except Exception:
            pass

    # Process openings
    for op_name, stats in opening_stats.items():
        op_total = stats["total"]
        op_wins = stats["wins"]
        win_rate = (op_wins + 0.5 * stats["draws"]) / op_total

        if win_rate >= 0.5 and op_total >= 1:
            strengths.append(
                InsightItem(
                    id=str(uuid.uuid4()),
                    category="openings",
                    title=f"High Win Rate in {op_name}",
                    description=f"Strong command of opening plans in {op_name}.",
                    metric=f"{int(win_rate * 100)}% win rate ({op_wins}/{op_total} games)",
                    focus_area=op_name,
                )
            )
        elif win_rate < 0.5 and op_total >= 1:
            weaknesses.append(
                InsightItem(
                    id=str(uuid.uuid4()),
                    category="openings",
                    title=f"Vulnerable in {op_name}",
                    description=f"Struggles to equalize or establish active plans in {op_name}.",
                    metric=f"{int(win_rate * 100)}% win rate ({op_wins}/{op_total} games)",
                    focus_area=op_name,
                )
            )

    # Tactics & Piece Safety
    if piece_drop_losses > 0:
        weaknesses.append(
            InsightItem(
                id=str(uuid.uuid4()),
                category="piece_safety",
                title="Tactical Piece Safety Blunders",
                description="Frequent piece drops or undefended pieces in sharp middlegames.",
                metric=f"{piece_drop_losses} game(s) with dropped piece or early collapse",
                focus_area="Piece Safety & Board Vision",
            )
        )
    else:
        strengths.append(
            InsightItem(
                id=str(uuid.uuid4()),
                category="piece_safety",
                title="Solid Piece Coordination",
                description="Consistently defends pieces and avoids unforced material blunders.",
                metric="0 catastrophic piece drops detected",
                focus_area="Piece Protection & Prophylaxis",
            )
        )

    if back_rank_losses > 0:
        weaknesses.append(
            InsightItem(
                id=str(uuid.uuid4()),
                category="tactics",
                title="Back-Rank Defense Vulnerability",
                description="Prone to back-rank mating patterns and trapped king alignments.",
                metric=f"{back_rank_losses} back-rank checkmate loss(es)",
                focus_area="Tactics: Back-Rank Defense",
            )
        )
    elif back_rank_wins > 0:
        strengths.append(
            InsightItem(
                id=str(uuid.uuid4()),
                category="tactics",
                title="Back-Rank Tactical Vision",
                description="Effectively spots and executes back-rank mating nets.",
                metric=f"{back_rank_wins} back-rank checkmate conversion(s)",
                focus_area="Tactics: Exploiting Back-Rank Weaknesses",
            )
        )

    # Time Management
    if lost_on_time > 0:
        weaknesses.append(
            InsightItem(
                id=str(uuid.uuid4()),
                category="time_management",
                title="Time-Trouble Collapses",
                description="Runs critically low on time, leading to flags or rushed blunders.",
                metric=f"{lost_on_time} loss(es) on time",
                focus_area="Clock Management & Practical Play",
            )
        )
    else:
        strengths.append(
            InsightItem(
                id=str(uuid.uuid4()),
                category="time_management",
                title="Paced Clock Management",
                description="Maintains healthy clock buffers without panicking under time control.",
                metric="0 losses on time",
                focus_area="Paced Decision-Making",
            )
        )

    # Endgame Conversion
    if endgame_games > 0:
        endgame_rate = endgame_wins / endgame_games
        if endgame_rate >= 0.5:
            strengths.append(
                InsightItem(
                    id=str(uuid.uuid4()),
                    category="endgames",
                    title="Effective Endgame Conversion",
                    description=(
                        "Patiently converts technical advantages when entering move 25+ endgames."
                    ),
                    metric=(
                        f"{int(endgame_rate * 100)}% conversion in long games "
                        f"({endgame_wins}/{endgame_games})"
                    ),
                    focus_area="Endgame Technique",
                )
            )
        else:
            weaknesses.append(
                InsightItem(
                    id=str(uuid.uuid4()),
                    category="endgames",
                    title="Endgame Technique Slippage",
                    description=(
                        "Struggles to hold drawn endgames or convert winning pawn majorities."
                    ),
                    metric=(
                        f"{int(endgame_rate * 100)}% conversion in long games "
                        f"({endgame_wins}/{endgame_games})"
                    ),
                    focus_area="Endgame Fundamentals",
                )
            )

    # Equal weighting: balance count of strengths and weaknesses if possible
    # Cap both at top 4
    strengths = strengths[:4]
    weaknesses = weaknesses[:4]

    return confidence, strengths, weaknesses
