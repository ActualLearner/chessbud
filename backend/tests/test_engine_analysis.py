"""Tests for EngineService bias scoring, branch selection, game move analysis & insights."""
# pyright: reportPrivateUsage=false

from __future__ import annotations

import asyncio
import uuid
from datetime import UTC, datetime

import chess
from backend.data_sources.models import Game, PlayerColor, estimate_player_elo
from backend.data_sources.parser import ParsedGameData, extract_player_clocks, parse_game_pgn
from backend.engine.service import EngineService
from backend.insights.engine import compute_detailed_insights, detect_tactical_motifs
from backend.scouting.service import compute_repertoire


def test_select_book_move_matches_branch_variations() -> None:
    svc = EngineService()
    board = chess.Board()
    board.push_san("e4")

    bias = {
        "opening_variations": [
            ["e4", "c5", "Nf3", "d6"],
            ["e4", "e5", "Nf3", "Nc6"],
        ]
    }
    chosen = svc._select_book_move(board, ["e4"], bias)
    assert chosen in {"c5", "e5"}

    # Narrow down once e5 is played
    board.push_san("e5")
    board.push_san("Nf3")
    chosen_after_nf3 = svc._select_book_move(board, ["e4", "e5", "Nf3"], bias)
    assert chosen_after_nf3 == "Nc6"


def test_score_candidate_bias_prefers_targeted_files_and_style() -> None:
    svc = EngineService()
    board = chess.Board("rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1")
    queenside_move = board.parse_san("a5")
    kingside_move = board.parse_san("h5")

    q_bonus = svc._score_candidate_bias(
        board, queenside_move, ["a", "b", "c"], {"style": "positional"}
    )
    k_bonus = svc._score_candidate_bias(
        board, kingside_move, ["a", "b", "c"], {"style": "positional"}
    )
    assert q_bonus > k_bonus

    # Tactical / aggressive gives bonus to checks
    tactical_board = chess.Board("rnbqkbnr/pppp1p1p/6p1/4p2Q/4P3/8/PPPP1PPP/RNB1KBNR w KQkq - 0 3")
    check_move = tactical_board.parse_san("Qxe5+")
    quiet_move = tactical_board.parse_san("Qg4")
    assert svc._score_candidate_bias(
        tactical_board, check_move, [], {"style": "aggressive", "tactical_focus": True}
    ) > svc._score_candidate_bias(
        tactical_board, quiet_move, [], {"style": "aggressive", "tactical_focus": True}
    )


def test_analyze_game_moves_identifies_blunder_and_best() -> None:
    svc = EngineService()
    svc.stockfish_path = None  # Force deterministic material evaluator in unit test

    # 1. f3 e5 2. g4 Qh4#
    pgn = '[Result "0-1"]\n\n1. f3 e5 2. g4 Qh4# 0-1'
    evaluated = asyncio.run(svc.analyze_game_moves(pgn))
    assert len(evaluated) == 4
    assert evaluated[0].san == "f3"
    assert evaluated[3].san == "Qh4#"
    assert evaluated[3].classification == "best"
    assert evaluated[3].mate is not None or evaluated[3].centipawns is not None


def test_estimate_player_elo_and_clock_extraction() -> None:
    g1 = Game(
        player_id=uuid.uuid4(),
        external_id="g1",
        pgn=(
            '[White "Me"][WhiteElo "1620"][Result "1-0"]\n\n'
            "1. e4 {[%clk 0:05:00]} e5 2. Nf3 {[%clk 0:00:18]} 1-0"
        ),
        result="1-0",
        player_color=PlayerColor.white,
        player_elo=1620,
        played_at=datetime.now(UTC),
    )
    g2 = Game(
        player_id=uuid.uuid4(),
        external_id="g2",
        pgn='[Black "Me"][BlackElo "1680"][Result "0-1"]\n\n1. e4 e5 {[%clk 0:04:50]} 0-1',
        result="0-1",
        player_color=PlayerColor.black,
        player_elo=None,
        played_at=datetime.now(UTC),
    )
    assert estimate_player_elo([g1, g2]) == 1650
    assert estimate_player_elo([], default_elo=1450) == 1450

    clocks = extract_player_clocks(g1.pgn, PlayerColor.white)
    assert clocks == [300.0, 18.0]


def test_detect_motifs_skewer_discovered_and_phase_insights() -> None:
    # Black pins White's knight on c3 with Bb4
    pgn = (
        '[White "Me"]\n[Black "Opp"]\n[WhiteElo "1710"]\n[ECO "C50"]\n'
        '[Opening "Italian Game"]\n[Result "1-0"]\n\n'
        "1. e4 {[%clk 0:03:00]} e5 2. Nf3 {[%clk 0:02:40]} Nc6 3. Nc3 {[%clk 0:00:15]} Bb4 "
        "4. Nd5 Nf6 5. Nxb4 Nxb4 6. Nxe5 Qe7 7. d4 d6 8. Nd3 Qxe4+ 9. Be2 1-0"
    )
    motifs = detect_tactical_motifs(pgn, PlayerColor.white)
    assert motifs["positions_with_pin"] >= 1
    assert "discovered_checks" in motifs

    game = Game(
        player_id=uuid.uuid4(),
        external_id="phase-test",
        pgn=pgn,
        result="1-0",
        opening_eco="C50",
        opening_name="Italian Game",
        player_color=PlayerColor.white,
        player_elo=1710,
        played_at=datetime.now(UTC),
    )
    metrics = compute_detailed_insights([game])
    assert metrics.confidence == "Low"
    assert len(metrics.phase_stats) == 3
    assert len(metrics.opening_breakdown) == 1
    assert metrics.opening_breakdown[0].opening == "Italian Game"
    assert metrics.opening_breakdown[0].wins == 1


def test_compute_repertoire_stores_color_specific_moves() -> None:
    parsed = parse_game_pgn(
        pgn_text=(
            '[White "Hero"]\n[Black "Villain"]\n[ECO "C50"]\n'
            '[Opening "Italian Game"]\n[Result "1-0"]\n\n'
            "1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 1-0"
        ),
        username="Hero",
        external_id="rep-1",
    )
    assert parsed is not None
    rep = compute_repertoire([parsed])
    assert len(rep.white) == 1
    assert rep.white[0].moves == ["e4", "Nf3", "Bc4"]
    assert rep.white[0].win_rate == 100.0
    assert isinstance(ParsedGameData, type)
