from __future__ import annotations

import io
from collections import defaultdict
from collections.abc import Sequence
from dataclasses import dataclass

import chess
import chess.pgn
from backend.data_sources.models import Game, PlayerColor, game_is_loss, game_is_win
from backend.openings.schemas import MoveTreeEntry, OpeningTrapItem, OpeningTreeResponse


@dataclass(frozen=True)
class _TheoryEdge:
    san: str
    eco: str
    opening_name: str
    note: str


_NAMED_LINES: list[tuple[str, str, list[str], str]] = [
    (
        "C50",
        "Italian Game",
        ["e4", "e5", "Nf3", "Nc6", "Bc4", "Bc5"],
        "Giuoco Piano classical setup",
    ),
    (
        "C55",
        "Italian Game: Two Knights",
        ["e4", "e5", "Nf3", "Nc6", "Bc4", "Nf6"],
        "Invites sharp central tactical play",
    ),
    (
        "C65",
        "Ruy Lopez: Berlin Defense",
        ["e4", "e5", "Nf3", "Nc6", "Bb5", "Nf6"],
        "Rock-solid anti-Spanish defense",
    ),
    (
        "C78",
        "Ruy Lopez: Morphy Defense",
        ["e4", "e5", "Nf3", "Nc6", "Bb5", "a6", "Ba4", "Nf6", "O-O", "Be7"],
        "Mainline Closed Spanish pressure",
    ),
    (
        "C45",
        "Scotch Game",
        ["e4", "e5", "Nf3", "Nc6", "d4", "exd4", "Nxd4"],
        "Early open center strike",
    ),
    (
        "B20",
        "Sicilian Defense",
        ["e4", "c5", "Nf3", "d6", "d4", "cxd4", "Nxd4", "Nf6", "Nc3", "a6"],
        "Najdorf asymmetric battleground",
    ),
    (
        "B76",
        "Sicilian Defense: Dragon",
        ["e4", "c5", "Nf3", "d6", "d4", "cxd4", "Nxd4", "Nf6", "Nc3", "g6"],
        "Kingside fianchetto counterattack",
    ),
    (
        "B22",
        "Sicilian Defense: Alapin",
        ["e4", "c5", "c3", "Nf6", "e5", "Nd5", "d4", "cxd4"],
        "Classical d4/e4 center expansion",
    ),
    (
        "B30",
        "Sicilian Defense: Rossolimo",
        ["e4", "c5", "Nf3", "Nc6", "Bb5", "g6"],
        "Positional structural tension vs ...Nc6",
    ),
    (
        "B12",
        "Caro-Kann Defense: Advance",
        ["e4", "c6", "d4", "d5", "e5", "Bf5"],
        "Develops light bishop outside pawn chain",
    ),
    (
        "B18",
        "Caro-Kann Defense: Classical",
        ["e4", "c6", "d4", "d5", "Nc3", "dxe4", "Nxe4", "Bf5"],
        "Clean central exchange with solid structure",
    ),
    (
        "C18",
        "French Defense: Winawer",
        ["e4", "e6", "d4", "d5", "Nc3", "Bb4", "e5", "c5"],
        "Sharp dark-square confrontation",
    ),
    (
        "C02",
        "French Defense: Advance",
        ["e4", "e6", "d4", "d5", "e5", "c5", "c3", "Nc6"],
        "Central pawn-chain tension against d4",
    ),
    (
        "B01",
        "Scandinavian Defense",
        ["e4", "d5", "exd5", "Qxd5", "Nc3", "Qa5"],
        "Immediate central challenge",
    ),
    (
        "D35",
        "Queen's Gambit Declined",
        ["d4", "d5", "c4", "e6", "Nc3", "Nf6", "cxd5", "exd5"],
        "Classical Carlsbad structure",
    ),
    (
        "D15",
        "Slav Defense",
        ["d4", "d5", "c4", "c6", "Nf3", "Nf6", "Nc3", "dxc4", "a4"],
        "Active queen's bishop development",
    ),
    (
        "D02",
        "London System",
        ["d4", "d5", "Nf3", "Nf6", "Bf4", "e6", "e3", "Bd6"],
        "Solid pyramid setup with Bf4",
    ),
    (
        "E60",
        "King's Indian Defense",
        ["d4", "Nf6", "c4", "g6", "Nc3", "Bg7", "e4", "d6"],
        "Hypermodern kingside attack setup",
    ),
    (
        "E20",
        "Nimzo-Indian Defense",
        ["d4", "Nf6", "c4", "e6", "Nc3", "Bb4", "e3", "O-O"],
        "Control over e4 via c3 pin",
    ),
    (
        "E00",
        "Catalan Opening",
        ["d4", "Nf6", "c4", "e6", "g3", "d5", "Bg2"],
        "Long-diagonal fianchetto pressure",
    ),
    (
        "A20",
        "English Opening",
        ["c4", "e5", "Nc3", "Nf6", "g3", "d5"],
        "Reversed Sicilian flank strategy",
    ),
]


def fen_position_key(board: chess.Board) -> str:
    """Return first 4 FEN fields (board, turn, castling, ep) to normalize transpositions."""
    parts = board.fen().split(" ")
    return " ".join(parts[:4])


def _build_theory_index() -> tuple[dict[str, dict[str, _TheoryEdge]], dict[str, tuple[str, str]]]:
    edges: dict[str, dict[str, _TheoryEdge]] = defaultdict(dict)
    node_names: dict[str, tuple[str, str]] = {}

    for eco, name, line, note in _NAMED_LINES:
        board = chess.Board()
        for idx, san in enumerate(line):
            pos_key = fen_position_key(board)
            try:
                move = board.parse_san(san)
            except ValueError:
                break
            canon = board.san(move)
            if canon not in edges[pos_key]:
                edges[pos_key][canon] = _TheoryEdge(
                    san=canon,
                    eco=eco,
                    opening_name=name,
                    note=note if idx == len(line) - 1 else f"Leads into {name}",
                )
            board.push(move)
            node_names[fen_position_key(board)] = (eco, name)

    return edges, node_names


_THEORY_EDGES, _THEORY_POSITIONS = _build_theory_index()


def build_player_move_tree(
    games: Sequence[Game],
    fen: str,
    color_filter: str = "all",
) -> OpeningTreeResponse:
    """Aggregate player games & curated theory continuations for any FEN node."""
    try:
        target_board = chess.Board(fen)
    except ValueError:
        target_board = chess.Board()

    target_key = fen_position_key(target_board)
    move_stats: dict[str, dict[str, int]] = defaultdict(
        lambda: {"games": 0, "wins": 0, "draws": 0, "losses": 0}
    )
    matching_games = 0
    fallback_opening_name: str | None = None
    fallback_eco: str | None = None

    for g in games:
        if color_filter == "white" and g.player_color != PlayerColor.white:
            continue
        if color_filter == "black" and g.player_color != PlayerColor.black:
            continue

        parsed = chess.pgn.read_game(io.StringIO(g.pgn))
        if not parsed:
            continue

        board = parsed.board()
        is_w = game_is_win(g.result, g.player_color)
        is_l = game_is_loss(g.result, g.player_color)

        for move in list(parsed.mainline_moves())[:20]:
            cur_key = fen_position_key(board)
            if cur_key == target_key:
                matching_games += 1
                san = board.san(move)
                move_stats[san]["games"] += 1
                if is_w:
                    move_stats[san]["wins"] += 1
                elif is_l:
                    move_stats[san]["losses"] += 1
                else:
                    move_stats[san]["draws"] += 1
                if not fallback_opening_name and g.opening_name:
                    fallback_opening_name = g.opening_name
                    fallback_eco = g.opening_eco
                break
            board.push(move)

    theory_map = _THEORY_EDGES.get(target_key, {})
    all_sans = set(move_stats.keys()) | set(theory_map.keys())
    entries: list[MoveTreeEntry] = []

    for san in all_sans:
        try:
            move = target_board.parse_san(san)
        except ValueError:
            continue
        canon_san = target_board.san(move)
        sim = target_board.copy(stack=False)
        sim.push(move)
        next_fen = sim.fen()
        stats = move_stats.get(san, {"games": 0, "wins": 0, "draws": 0, "losses": 0})
        cnt = stats["games"]
        wr = round(((stats["wins"] + 0.5 * stats["draws"]) / cnt) * 100.0, 1) if cnt > 0 else 0.0
        edge = theory_map.get(san)

        entries.append(
            MoveTreeEntry(
                san=canon_san,
                uci=move.uci(),
                next_fen=next_fen,
                games=cnt,
                wins=stats["wins"],
                draws=stats["draws"],
                losses=stats["losses"],
                win_rate=wr,
                is_theory=edge is not None,
                theory_note=edge.note if edge else None,
                eco=edge.eco if edge else None,
                opening_name=edge.opening_name if edge else None,
            )
        )

    entries.sort(key=lambda e: (e.games, 1 if e.is_theory else 0, e.win_rate), reverse=True)
    node_eco, node_name = _THEORY_POSITIONS.get(target_key, (fallback_eco, fallback_opening_name))

    return OpeningTreeResponse(
        fen=target_board.fen(),
        fen_key=target_key,
        eco=node_eco,
        opening_name=node_name
        or ("Starting Position" if target_board.fullmove_number == 1 else "Middlegame Branch"),
        total_matching_games=matching_games,
        moves=entries,
    )


def get_curated_traps() -> list[OpeningTrapItem]:
    """Return classic annotated opening traps for study & tactical alertness."""
    raw_traps = [
        (
            "legal-mate",
            "C41",
            "Légal's Mate",
            "White",
            "Beginner",
            [
                "e4",
                "e5",
                "Nf3",
                "d6",
                "Bc4",
                "Bg4",
                "Nc3",
                "g6",
                "Nxe5",
                "Bxd1",
                "Bxf7+",
                "Ke7",
                "Nd5#",
            ],
            "5.Nxe5!?",
            "Sacrifices the pinned queen to deliver mate with two knights and the c4 bishop.",
        ),
        (
            "fishing-pole",
            "C65",
            "Ruy Lopez: Fishing Pole Trap",
            "Black",
            "Intermediate",
            ["e4", "e5", "Nf3", "Nc6", "Bb5", "Nf6", "O-O", "Ng4", "h3", "h5", "hxg4", "hxg4"],
            "6...h5! inviting 7.hxg4??",
            "Taking the g4 knight rips open the h-file so ...Qh4 threats become lethal.",
        ),
        (
            "noahs-ark",
            "C71",
            "Ruy Lopez: Noah's Ark Trap",
            "Black",
            "Intermediate",
            [
                "e4",
                "e5",
                "Nf3",
                "Nc6",
                "Bb5",
                "a6",
                "Ba4",
                "d6",
                "d4",
                "b5",
                "Bb3",
                "Nxd4",
                "Nxd4",
                "exd4",
                "Qxd4",
                "c5",
                "Qd5",
                "Be6",
                "Qc6+",
                "Bd7",
                "Qd5",
                "c4",
            ],
            "11...c4 traps the b3 bishop",
            (
                "Playing Qxd4 instead of c3 walks into ...c5 and ...c4 locking away the "
                "light-squared bishop."
            ),
        ),
        (
            "siberian-trap",
            "B21",
            "Smith-Morra: Siberian Trap",
            "Black",
            "Intermediate",
            [
                "e4",
                "c5",
                "d4",
                "cxd4",
                "c3",
                "dxc3",
                "Nxc3",
                "Nc6",
                "Nf3",
                "e6",
                "Bc4",
                "Qc7",
                "O-O",
                "Nf6",
                "Qe2",
                "Ng4",
                "h3",
                "Nd4",
            ],
            "9...Nd4! attacking Qe2 and threatening ...Nxf3+/...Qh2#",
            "Overlooks the dual threat against both the e2 queen and f3 defender.",
        ),
        (
            "fried-liver",
            "C57",
            "Italian: Fried Liver Sacrifice",
            "White",
            "Beginner",
            [
                "e4",
                "e5",
                "Nf3",
                "Nc6",
                "Bc4",
                "Nf6",
                "Ng5",
                "d5",
                "exd5",
                "Nxd5",
                "Nxf7",
                "Kxf7",
                "Qf3+",
            ],
            "6.Nxf7! Kxf7 7.Qf3+",
            "Exposes Black's king into the center with fatal pin pressure against d5.",
        ),
        (
            "lasker-trap",
            "D08",
            "Albin Countergambit: Lasker Trap",
            "Black",
            "Advanced",
            [
                "d4",
                "d5",
                "c4",
                "e5",
                "dxe5",
                "d4",
                "e3",
                "Bb4+",
                "Bd2",
                "dxe3",
                "Bxb4",
                "exf2+",
                "Ke2",
                "fxg1=N+",
            ],
            "7...fxg1=N+! underpromotion",
            "Underpromoting to a knight keeps the king in check while guarding against Qxf8+.",
        ),
    ]

    result: list[OpeningTrapItem] = []
    for tid, eco, name, side, diff, sans, punishment, explanation in raw_traps:
        board = chess.Board()
        valid_sans: list[str] = []
        for s in sans:
            mv = board.parse_san(s)
            valid_sans.append(board.san(mv))
            board.push(mv)
        result.append(
            OpeningTrapItem(
                id=tid,
                eco=eco,
                name=name,
                side=side,
                difficulty=diff,
                moves=valid_sans,
                trigger_fen=board.fen(),
                punishment=punishment,
                explanation=explanation,
            )
        )
    return result
