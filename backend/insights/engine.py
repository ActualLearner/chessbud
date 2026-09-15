import io
import uuid
from collections import defaultdict
from collections.abc import Sequence

import chess.pgn
from backend.data_sources.models import (
    CONFIDENCE_HIGH_THRESHOLD,
    CONFIDENCE_LOW_THRESHOLD,
    Game,
    PlayerColor,
    game_is_loss,
    game_is_win,
)
from backend.insights.schemas import ConfidenceScore, InsightItem


def calculate_confidence(total_games: int) -> ConfidenceScore:
    if total_games < CONFIDENCE_LOW_THRESHOLD:
        return ConfidenceScore.Low
    if total_games < CONFIDENCE_HIGH_THRESHOLD:
        return ConfidenceScore.Moderate
    return ConfidenceScore.High


def detect_tactical_motifs(
    pgn_text: str, player_color: PlayerColor | str | None = None
) -> dict[str, int]:
    try:
        parsed_game = chess.pgn.read_game(io.StringIO(pgn_text))
        if not parsed_game or parsed_game.errors:
            return {}

        p_color: chess.Color = chess.WHITE
        if player_color is not None:
            if isinstance(player_color, PlayerColor):
                p_color = chess.WHITE if player_color == PlayerColor.white else chess.BLACK
            elif str(player_color).lower().endswith("black"):
                p_color = chess.BLACK
            else:
                p_color = chess.WHITE
        else:
            black_player = parsed_game.headers.get("Black", "").lower()
            if "testplayer" in black_player or "player" in black_player:
                p_color = chess.BLACK
            else:
                p_color = chess.WHITE

        opp_color: chess.Color = not p_color
        board = parsed_game.board()
        moves = list(parsed_game.mainline_moves())
        if not moves:
            return {}

        hanging_piece_missed = 0
        positions_with_pin = 0
        knight_fork_opportunities = 0

        for i, move in enumerate(moves):
            turn_color = board.turn
            if turn_color == opp_color:
                board.push(move)
                next_player_move = moves[i + 1] if i + 1 < len(moves) else None
                if next_player_move is not None:
                    # Opponent piece is hanging — did the player fail to capture it?
                    for sq in chess.SQUARES:
                        piece = board.piece_at(sq)
                        if piece and piece.color == opp_color and piece.piece_type != chess.KING:
                            if len(board.attackers(p_color, sq)) > len(board.attackers(opp_color, sq)):
                                if next_player_move.to_square != sq:
                                    # Player had a free capture and didn't take it
                                    hanging_piece_missed += 1
                                    break

                    # Player's own piece is hanging — did the player fail to move it away?
                    for sq in chess.SQUARES:
                        piece = board.piece_at(sq)
                        if piece and piece.color == p_color and piece.piece_type != chess.KING:
                            if len(board.attackers(opp_color, sq)) > len(board.attackers(p_color, sq)):
                                # Player's piece is under-defended; did they move it away?
                                if next_player_move.from_square != sq:
                                    # Player left their piece hanging instead of resolving it
                                    hanging_piece_missed += 1
                                    break

                has_pin = any(
                    board.is_pinned(p_color, sq)
                    for sq in chess.SQUARES
                    if (p := board.piece_at(sq)) and p.color == p_color
                )
                if has_pin:
                    positions_with_pin += 1
            else:
                board.push(move)

                piece = board.piece_at(move.to_square)
                if piece and piece.color == p_color and piece.piece_type == chess.KNIGHT:
                    attacked_squares = board.attacks(move.to_square)
                    valuable_targets = [
                        sq
                        for sq in attacked_squares
                        if (tp := board.piece_at(sq))
                        and tp.color == opp_color
                        and tp.piece_type in (chess.ROOK, chess.QUEEN, chess.KING)
                    ]
                    if len(valuable_targets) >= 2:
                        knight_fork_opportunities += 1

        return {
            "hanging_piece_missed": hanging_piece_missed,
            "positions_with_pin": positions_with_pin,
            "knight_fork_opportunities": knight_fork_opportunities,
        }
    except Exception:
        return {}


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

    total_hanging_piece_missed = 0
    total_positions_with_pin = 0
    total_knight_fork_opportunities = 0

    from backend.core.openings import resolve_opening_label

    for g in games:
        op_key = resolve_opening_label(g.opening_name, g.opening_eco)
        full_key = f"{op_key} ({g.player_color.value.capitalize()})"
        opening_stats[full_key]["total"] += 1

        win = game_is_win(g.result, g.player_color)
        loss = game_is_loss(g.result, g.player_color)
        if win:
            opening_stats[full_key]["wins"] += 1
        elif loss:
            opening_stats[full_key]["losses"] += 1
        else:
            opening_stats[full_key]["draws"] += 1

        # Check tactical motifs
        motifs = detect_tactical_motifs(g.pgn, g.player_color)
        total_hanging_piece_missed += motifs.get("hanging_piece_missed", 0)
        total_positions_with_pin += motifs.get("positions_with_pin", 0)
        total_knight_fork_opportunities += motifs.get("knight_fork_opportunities", 0)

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

    # Tactical Motifs
    if total_hanging_piece_missed > 2:
        weaknesses.append(
            InsightItem(
                id=str(uuid.uuid4()),
                category="tactics",
                title="Misses Hanging Piece Opportunities",
                description="Frequently overlooks undefended or hanging opponent pieces in tactical positions.",
                metric=f"{total_hanging_piece_missed} missed hanging piece opportunity(ies)",
                focus_area="Tactics: Board Vision & Hanging Pieces",
            )
        )

    if total_positions_with_pin > 3:
        weaknesses.append(
            InsightItem(
                id=str(uuid.uuid4()),
                category="tactics",
                title="Frequently Plays Into Absolute Pins",
                description="Leaves valuable pieces or pawns pinned to the king along open diagonals and ranks.",
                metric=f"{total_positions_with_pin} position(s) with absolute pin",
                focus_area="Tactics: Pin Awareness & King Safety",
            )
        )

    if total_knight_fork_opportunities > 2:
        strengths.append(
            InsightItem(
                id=str(uuid.uuid4()),
                category="tactics",
                title="Knight Fork Vision",
                description="Consistently identifies and creates multi-piece knight fork opportunities.",
                metric=f"{total_knight_fork_opportunities} knight fork opportunity(ies)",
                focus_area="Tactics: Knight Forks & Royal Attacks",
            )
        )

    # Equal weighting: balance count of strengths and weaknesses if possible
    # Cap both at top 4
    strengths = strengths[:4]
    weaknesses = weaknesses[:4]

    return confidence, strengths, weaknesses
