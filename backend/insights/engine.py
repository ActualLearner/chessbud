import io
import uuid
from collections import defaultdict
from collections.abc import Sequence
from dataclasses import dataclass

import chess
import chess.pgn
from backend.core.openings import resolve_opening_label
from backend.data_sources.models import (
    CONFIDENCE_HIGH_THRESHOLD,
    CONFIDENCE_LOW_THRESHOLD,
    Game,
    PlayerColor,
    game_is_loss,
    game_is_win,
)
from backend.data_sources.parser import extract_player_clocks
from backend.insights.schemas import (
    ConfidenceScore,
    EndgameSubtypeItem,
    InsightItem,
    OpeningStatsItem,
    PhaseStatsItem,
)

_SLIDER_DIRS: dict[chess.PieceType, tuple[tuple[int, int], ...]] = {
    chess.BISHOP: ((-1, -1), (-1, 1), (1, -1), (1, 1)),
    chess.ROOK: ((-1, 0), (1, 0), (0, -1), (0, 1)),
    chess.QUEEN: (
        (-1, -1),
        (-1, 1),
        (1, -1),
        (1, 1),
        (-1, 0),
        (1, 0),
        (0, -1),
        (0, 1),
    ),
}

_PIECE_VALUE = {
    chess.PAWN: 1,
    chess.KNIGHT: 3,
    chess.BISHOP: 3,
    chess.ROOK: 5,
    chess.QUEEN: 9,
    chess.KING: 100,
}


@dataclass
class DetailedInsightsResult:
    confidence: ConfidenceScore
    strengths: list[InsightItem]
    weaknesses: list[InsightItem]
    win_count: int
    loss_count: int
    draw_count: int
    opening_breakdown: list[OpeningStatsItem]
    phase_stats: list[PhaseStatsItem]
    endgame_subtypes: list[EndgameSubtypeItem]
    tactical_motifs: dict[str, int]


def calculate_confidence(total_games: int) -> ConfidenceScore:
    if total_games < CONFIDENCE_LOW_THRESHOLD:
        return ConfidenceScore.Low
    if total_games < CONFIDENCE_HIGH_THRESHOLD:
        return ConfidenceScore.Moderate
    return ConfidenceScore.High


def _count_skewers_from_square(
    board: chess.Board,
    sq: chess.Square,
    piece_type: chess.PieceType,
    opp_color: chess.Color,
) -> int:
    dirs = _SLIDER_DIRS.get(piece_type, ())
    if not dirs:
        return 0
    f0 = chess.square_file(sq)
    r0 = chess.square_rank(sq)
    skewers = 0
    for df, dr in dirs:
        first_piece: chess.Piece | None = None
        f, r = f0 + df, r0 + dr
        while 0 <= f <= 7 and 0 <= r <= 7:
            target = board.piece_at(chess.square(f, r))
            if target is not None:
                if first_piece is None:
                    if target.color != opp_color:
                        break
                    first_piece = target
                else:
                    if (
                        target.color == opp_color
                        and _PIECE_VALUE[first_piece.piece_type] > _PIECE_VALUE[target.piece_type]
                    ):
                        skewers += 1
                    break
            f += df
            r += dr
    return skewers


def _classify_endgame(board: chess.Board) -> str:
    queens = len(board.pieces(chess.QUEEN, chess.WHITE)) + len(
        board.pieces(chess.QUEEN, chess.BLACK)
    )
    rooks = len(board.pieces(chess.ROOK, chess.WHITE)) + len(
        board.pieces(chess.ROOK, chess.BLACK)
    )
    minors = (
        len(board.pieces(chess.BISHOP, chess.WHITE))
        + len(board.pieces(chess.BISHOP, chess.BLACK))
        + len(board.pieces(chess.KNIGHT, chess.WHITE))
        + len(board.pieces(chess.KNIGHT, chess.BLACK))
    )
    if queens == 0 and rooks == 0 and minors == 0:
        return "Pawn Endgame"
    if queens == 0 and rooks > 0 and minors == 0:
        return "Rook Endgame"
    if queens == 0 and rooks == 0 and minors > 0:
        return "Minor Piece Endgame"
    return "Queen & Heavy Endgame"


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
            p_color = (
                chess.BLACK
                if ("testplayer" in black_player or "player" in black_player)
                else chess.WHITE
            )

        opp_color: chess.Color = not p_color
        board = parsed_game.board()
        moves = list(parsed_game.mainline_moves())
        if not moves:
            return {}

        hanging_piece_missed = 0
        positions_with_pin = 0
        knight_fork_opportunities = 0
        skewer_opportunities = 0
        discovered_checks = 0

        for i, move in enumerate(moves):
            turn_color = board.turn
            if turn_color == opp_color:
                board.push(move)
                next_player_move = moves[i + 1] if i + 1 < len(moves) else None
                if next_player_move is not None:
                    # Opponent piece is hanging — did the player fail to capture it?
                    for sq in chess.SQUARES:
                        piece = board.piece_at(sq)
                        if (
                            piece
                            and piece.color == opp_color
                            and piece.piece_type != chess.KING
                            and len(board.attackers(p_color, sq))
                            > len(board.attackers(opp_color, sq))
                            and next_player_move.to_square != sq
                        ):
                            hanging_piece_missed += 1
                            break

                    # Player's own piece is hanging — did the player fail to move it away?
                    for sq in chess.SQUARES:
                        piece = board.piece_at(sq)
                        if (
                            piece
                            and piece.color == p_color
                            and piece.piece_type != chess.KING
                            and len(board.attackers(opp_color, sq))
                            > len(board.attackers(p_color, sq))
                            and next_player_move.from_square != sq
                        ):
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
                opp_king = board.king(opp_color)
                was_giving_check = board.is_check()
                board.push(move)

                piece = board.piece_at(move.to_square)
                if piece and piece.color == p_color:
                    if piece.piece_type == chess.KNIGHT:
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
                    elif piece.piece_type in (chess.BISHOP, chess.ROOK, chess.QUEEN):
                        skewer_opportunities += _count_skewers_from_square(
                            board, move.to_square, piece.piece_type, opp_color
                        )

                    if (
                        not was_giving_check
                        and board.is_check()
                        and opp_king is not None
                        and move.to_square not in board.checkers()
                    ):
                        discovered_checks += 1

        return {
            "hanging_piece_missed": hanging_piece_missed,
            "positions_with_pin": positions_with_pin,
            "knight_fork_opportunities": knight_fork_opportunities,
            "skewer_opportunities": skewer_opportunities,
            "discovered_checks": discovered_checks,
        }
    except Exception:
        return {}


def compute_detailed_insights(games: Sequence[Game]) -> DetailedInsightsResult:
    total = len(games)
    confidence = calculate_confidence(total)
    if total == 0:
        return DetailedInsightsResult(
            confidence=confidence,
            strengths=[],
            weaknesses=[],
            win_count=0,
            loss_count=0,
            draw_count=0,
            opening_breakdown=[],
            phase_stats=[],
            endgame_subtypes=[],
            tactical_motifs={},
        )

    strengths: list[InsightItem] = []
    weaknesses: list[InsightItem] = []

    opening_stats: dict[tuple[str, str], dict[str, object]] = {}
    phase_buckets: dict[str, dict[str, int]] = {
        "Opening": {"games": 0, "wins": 0, "losses": 0, "draws": 0},
        "Middlegame": {"games": 0, "wins": 0, "losses": 0, "draws": 0},
        "Endgame": {"games": 0, "wins": 0, "losses": 0, "draws": 0},
    }
    endgame_subtype_buckets: dict[str, dict[str, int]] = defaultdict(
        lambda: {"games": 0, "wins": 0}
    )

    win_count = 0
    loss_count = 0
    draw_count = 0
    lost_on_time = 0
    time_trouble_games = 0
    piece_drop_losses = 0
    back_rank_losses = 0
    back_rank_wins = 0

    total_hanging_piece_missed = 0
    total_positions_with_pin = 0
    total_knight_fork_opportunities = 0
    total_skewers = 0
    total_discovered_checks = 0

    for g in games:
        op_label = resolve_opening_label(g.opening_name, g.opening_eco)
        color_label = g.player_color.value.capitalize()
        op_key = (op_label, color_label)
        if op_key not in opening_stats:
            opening_stats[op_key] = {
                "eco": g.opening_eco,
                "opening": op_label,
                "color": color_label,
                "games": 0,
                "wins": 0,
                "losses": 0,
                "draws": 0,
            }

        bucket = opening_stats[op_key]
        bucket["games"] = int(bucket["games"]) + 1  # type: ignore[arg-type]

        win = game_is_win(g.result, g.player_color)
        loss = game_is_loss(g.result, g.player_color)
        if win:
            win_count += 1
            bucket["wins"] = int(bucket["wins"]) + 1  # type: ignore[arg-type]
        elif loss:
            loss_count += 1
            bucket["losses"] = int(bucket["losses"]) + 1  # type: ignore[arg-type]
        else:
            draw_count += 1
            bucket["draws"] = int(bucket["draws"]) + 1  # type: ignore[arg-type]

        motifs = detect_tactical_motifs(g.pgn, g.player_color)
        total_hanging_piece_missed += motifs.get("hanging_piece_missed", 0)
        total_positions_with_pin += motifs.get("positions_with_pin", 0)
        total_knight_fork_opportunities += motifs.get("knight_fork_opportunities", 0)
        total_skewers += motifs.get("skewer_opportunities", 0)
        total_discovered_checks += motifs.get("discovered_checks", 0)

        clocks = extract_player_clocks(g.pgn, g.player_color)
        if clocks and min(clocks) < 30.0:
            time_trouble_games += 1

        try:
            parsed_game = chess.pgn.read_game(io.StringIO(g.pgn))
            if parsed_game:
                term = str(parsed_game.headers.get("Termination", "")).lower()
                if "time" in term and loss:
                    lost_on_time += 1

                moves_list = list(parsed_game.mainline_moves())
                moves_count = len(moves_list)

                decisive_phase = (
                    "Opening"
                    if moves_count < 22
                    else ("Middlegame" if moves_count < 50 else "Endgame")
                )
                p_bucket = phase_buckets[decisive_phase]
                p_bucket["games"] += 1
                if win:
                    p_bucket["wins"] += 1
                elif loss:
                    p_bucket["losses"] += 1
                else:
                    p_bucket["draws"] += 1

                if moves_count >= 50:
                    board = parsed_game.board()
                    for mv in moves_list[:50]:
                        board.push(mv)
                    subtype = _classify_endgame(board)
                    endgame_subtype_buckets[subtype]["games"] += 1
                    if win:
                        endgame_subtype_buckets[subtype]["wins"] += 1

                pgn_lower = g.pgn.lower()
                if ("back rank" in pgn_lower or "#" in pgn_lower) and moves_list:
                    to_rank = chess.square_rank(moves_list[-1].to_square)
                    if to_rank in (0, 7) and "#" in pgn_lower:
                        if loss:
                            back_rank_losses += 1
                        elif win:
                            back_rank_wins += 1

                is_drop_loss = loss and "resigned" in term and moves_count < 30
                if "blunder" in pgn_lower or "drop" in pgn_lower or is_drop_loss:
                    piece_drop_losses += 1
        except Exception:
            pass

    opening_breakdown: list[OpeningStatsItem] = []
    for data in opening_stats.values():
        op_total = int(data["games"])  # type: ignore[arg-type]
        op_wins = int(data["wins"])  # type: ignore[arg-type]
        op_draws = int(data["draws"])  # type: ignore[arg-type]
        op_losses = int(data["losses"])  # type: ignore[arg-type]
        win_rate = (op_wins + 0.5 * op_draws) / op_total
        op_label = str(data["opening"])
        color_label = str(data["color"])
        full_key = f"{op_label} ({color_label})"
        eco_val = str(data["eco"]) if data["eco"] else None

        opening_breakdown.append(
            OpeningStatsItem(
                eco=eco_val,
                opening=op_label,
                color=color_label,
                games=op_total,
                wins=op_wins,
                draws=op_draws,
                losses=op_losses,
                win_rate=round(win_rate * 100.0, 1),
            )
        )

        if win_rate >= 0.5 and op_total >= 1:
            strengths.append(
                InsightItem(
                    id=str(uuid.uuid4()),
                    category="openings",
                    title=f"High Win Rate in {full_key}",
                    description=f"Strong command of opening plans in {full_key}.",
                    metric=f"{int(win_rate * 100)}% win rate ({op_wins}/{op_total} games)",
                    focus_area=full_key,
                )
            )
        elif win_rate < 0.5 and op_total >= 1:
            weaknesses.append(
                InsightItem(
                    id=str(uuid.uuid4()),
                    category="openings",
                    title=f"Vulnerable in {full_key}",
                    description=f"Struggles to equalize or establish active plans in {full_key}.",
                    metric=f"{int(win_rate * 100)}% win rate ({op_wins}/{op_total} games)",
                    focus_area=full_key,
                )
            )

    opening_breakdown.sort(key=lambda x: x.games, reverse=True)

    # Piece safety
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

    # Back-rank tactics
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

    # Time management
    if lost_on_time > 0 or time_trouble_games >= 2:
        metric_msg = (
            f"{lost_on_time} loss(es) on time"
            if lost_on_time > 0
            else f"{time_trouble_games} games under 30s clock scramble"
        )
        weaknesses.append(
            InsightItem(
                id=str(uuid.uuid4()),
                category="time_management",
                title="Time-Trouble Collapses",
                description="Runs critically low on time, leading to flags or rushed blunders.",
                metric=metric_msg,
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

    # Endgame conversion
    endgame_bucket = phase_buckets["Endgame"]
    endgame_games = endgame_bucket["games"]
    endgame_wins = endgame_bucket["wins"]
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

    # Tactical motifs
    if total_hanging_piece_missed > 2:
        weaknesses.append(
            InsightItem(
                id=str(uuid.uuid4()),
                category="tactics",
                title="Misses Hanging Piece Opportunities",
                description=(
                    "Frequently overlooks undefended or hanging opponent pieces "
                    "in tactical positions."
                ),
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
                description=(
                    "Leaves valuable pieces or pawns pinned to the king along "
                    "open diagonals and ranks."
                ),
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
                description="Consistently identifies and creates multi-piece knight fork tactics.",
                metric=f"{total_knight_fork_opportunities} knight fork opportunity(ies)",
                focus_area="Tactics: Knight Forks & Royal Attacks",
            )
        )

    if total_skewers + total_discovered_checks > 1:
        strengths.append(
            InsightItem(
                id=str(uuid.uuid4()),
                category="tactics",
                title="Line & Discovery Tactics",
                description="Actively spots skewers and discovered checks along open lines.",
                metric=(
                    f"{total_skewers} skewer(s), {total_discovered_checks} discovered check(s)"
                ),
                focus_area="Tactics: Skewers & Discovered Attacks",
            )
        )

    phase_stats = [
        PhaseStatsItem(
            phase=phase_name,
            games=vals["games"],
            wins=vals["wins"],
            losses=vals["losses"],
            draws=vals["draws"],
            win_rate=round(
                ((vals["wins"] + 0.5 * vals["draws"]) / vals["games"]) * 100.0, 1
            )
            if vals["games"] > 0
            else 0.0,
        )
        for phase_name, vals in phase_buckets.items()
    ]

    endgame_subtypes = [
        EndgameSubtypeItem(
            subtype=sub,
            games=vals["games"],
            wins=vals["wins"],
            win_rate=round((vals["wins"] / vals["games"]) * 100.0, 1) if vals["games"] > 0 else 0.0,
        )
        for sub, vals in endgame_subtype_buckets.items()
    ]

    tactical_motifs = {
        "hanging_pieces_missed": total_hanging_piece_missed,
        "pins_against_king": total_positions_with_pin,
        "knight_forks": total_knight_fork_opportunities,
        "skewers": total_skewers,
        "discovered_checks": total_discovered_checks,
        "time_trouble_games": time_trouble_games,
    }

    return DetailedInsightsResult(
        confidence=confidence,
        strengths=strengths[:4],
        weaknesses=weaknesses[:4],
        win_count=win_count,
        loss_count=loss_count,
        draw_count=draw_count,
        opening_breakdown=opening_breakdown[:12],
        phase_stats=phase_stats,
        endgame_subtypes=endgame_subtypes,
        tactical_motifs=tactical_motifs,
    )


def compute_insights(
    games: Sequence[Game],
) -> tuple[ConfidenceScore, list[InsightItem], list[InsightItem]]:
    detailed = compute_detailed_insights(games)
    return detailed.confidence, detailed.strengths, detailed.weaknesses
