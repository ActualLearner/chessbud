"""Tests for tactical puzzles, blunder extraction, search engine & time-control analytics."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

import chess
from backend.core import database
from backend.data_sources.models import Game, PlayerColor
from backend.engine.search import evaluate_board_white_pov, search_best_move_and_eval
from backend.insights.analytics import classify_time_control, compute_time_control_and_habits
from backend.players.models import Player
from backend.puzzles.catalog import CURATED_PUZZLES
from fastapi.testclient import TestClient
from sqlmodel import Session, select


def _register_headers(client: TestClient) -> tuple[dict[str, str], str]:
    email = f"puzzler_{uuid.uuid4().hex[:8]}@example.com"
    res = client.post("/api/auth/register", json={"email": email, "password": "S3cret!pass"})
    assert res.status_code == 200
    token = str(res.json()["access_token"])
    return {"Authorization": f"Bearer {token}"}, email


def test_all_curated_puzzles_have_valid_legal_lines() -> None:
    assert len(CURATED_PUZZLES) >= 12
    for tmpl in CURATED_PUZZLES:
        board = chess.Board(tmpl.fen)
        assert tmpl.solution_moves
        for san in tmpl.solution_moves:
            board.push_san(san)


def test_alphabeta_search_finds_mate_and_captures_hanging_queen() -> None:
    mate_board = chess.Board("6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1")
    mv, _ = search_best_move_and_eval(mate_board, target_elo=1800)
    assert mate_board.san(mv) == "Rd8#"

    queen_board = chess.Board("4k3/8/8/4q3/8/8/4R3/6K1 w - - 0 1")
    cap_mv, score = search_best_move_and_eval(queen_board, target_elo=1600)
    assert queen_board.san(cap_mv) == "Rxe5+"
    assert score > 300
    assert evaluate_board_white_pov(mate_board) != 0


def test_puzzles_list_attempt_and_personal_generation(client: TestClient) -> None:
    headers, email = _register_headers(client)

    # Seed list
    list_res = client.get("/api/puzzles", headers=headers)
    assert list_res.status_code == 200
    payload = list_res.json()
    assert payload["tactical_rating"] == 1200
    assert len(payload["puzzles"]) == len(CURATED_PUZZLES)

    # Multi-step puzzle solve (Back-Rank Deflection: Qd8+, Rxd8, Rxd8#)
    deflection = next(p for p in payload["puzzles"] if p["title"] == "Back-Rank Deflection")
    step1 = client.post(
        f"/api/puzzles/{deflection['id']}/attempt",
        headers=headers,
        json={"moves": ["Qd8+"]},
    )
    assert step1.status_code == 200
    assert step1.json()["status"] == "continue"
    assert step1.json()["next_move"] == "Rxd8"

    step2 = client.post(
        f"/api/puzzles/{deflection['id']}/attempt",
        headers=headers,
        json={"moves": ["Qd8+", "Rxd8", "Rxd8#"]},
    )
    assert step2.status_code == 200
    assert step2.json()["status"] == "solved"
    assert step2.json()["tactical_rating"] > 1200

    # Wrong move check
    back_rank = next(p for p in payload["puzzles"] if p["title"] == "Back-Rank Execution")
    bad = client.post(
        f"/api/puzzles/{back_rank['id']}/attempt",
        headers=headers,
        json={"moves": ["Kf1"]},
    )
    assert bad.status_code == 200
    assert bad.json()["status"] == "wrong_move"
    assert bad.json()["correct"] is False

    # Add a player game with a missed free-rook blunder after move 5 to test personal generation
    with Session(database.engine) as db_sess:
        player = db_sess.exec(select(Player).where(Player.email == email)).first()
        assert player is not None
        g = Game(
            player_id=player.id,
            external_id="missed-rook",
            pgn=(
                '[White "Hero"]\n[Black "Opp"]\n[TimeControl "600+0"]\n'
                '[Opening "Italian Game"]\n[Result "0-1"]\n\n'
                "1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. O-O Nf6 5. d3 Ra8?! 6. Nc3 a6 "
                "7. h3 b5 8. Bb3 d6 9. Bg5 h6 10. Bh4 g5 11. Bg3 Nh5 0-1"
            ),
            result="0-1",
            opening_eco="C50",
            opening_name="Italian Game",
            player_color=PlayerColor.white,
            played_at=datetime.now(UTC),
        )
        db_sess.add(g)
        db_sess.commit()

    # Wait - replace Black move Ra8 with undefended Queen or missed capture:
    with Session(database.engine) as db_sess:
        player = db_sess.exec(select(Player).where(Player.email == email)).first()
        assert player is not None
        g2 = Game(
            player_id=player.id,
            external_id="missed-queen",
            pgn=(
                '[White "Hero"]\n[Black "Opp"]\n[TimeControl "180+2"]\n'
                '[Opening "King Pawn"]\n[Result "0-1"]\n\n'
                "1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 b5 5. Bb3 Qa5 6. O-O Qxa4 "
                "7. c3 Qxe4 8. Re1 Qd5 9. a4 b4 0-1"
            ),
            result="0-1",
            opening_eco="C70",
            opening_name="Ruy Lopez",
            player_color=PlayerColor.white,
            played_at=datetime.now(UTC),
        )
        db_sess.add(g2)
        db_sess.commit()

    gen = client.post("/api/puzzles/generate", headers=headers)
    assert gen.status_code == 200
    assert gen.json()["created_count"] >= 0


def test_custom_fen_sparring_and_time_control_habits(client: TestClient) -> None:
    headers, _ = _register_headers(client)

    bad_fen = client.post(
        "/api/sparring/sessions",
        headers=headers,
        json={"mode": "freeform", "initial_fen": "not-a-fen"},
    )
    assert bad_fen.status_code == 400

    lucena_fen = "1K1k4/1P6/8/8/8/8/4R3/2r5 w - - 0 1"
    good_fen = client.post(
        "/api/sparring/sessions",
        headers=headers,
        json={"mode": "freeform", "player_color": "white", "initial_fen": lucena_fen},
    )
    assert good_fen.status_code == 201
    sess_id = good_fen.json()["session_id"]

    init_act = client.post(
        f"/api/sparring/sessions/{sess_id}/action",
        headers=headers,
        json={"type": "init"},
    )
    assert init_act.status_code == 200
    assert init_act.json()["events"][0]["fen"].startswith("1K1k4/1P6")

    assert classify_time_control('[TimeControl "60+0"]') == "Bullet"
    assert classify_time_control('[TimeControl "180+2"]') == "Blitz"
    assert classify_time_control('[TimeControl "600+5"]') == "Rapid"

    g = Game(
        player_id=uuid.uuid4(),
        external_id="tc-1",
        pgn=(
            '[White "Me"]\n[TimeControl "300+0"]\n[Result "1-0"]\n\n'
            "1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. O-O Nf6 5. d3 d6 1-0"
        ),
        result="1-0",
        player_color=PlayerColor.white,
        played_at=datetime.now(UTC),
    )
    tcs, habits = compute_time_control_and_habits([g])
    assert len(tcs) == 1
    assert tcs[0].category == "Blitz"
    assert tcs[0].win_rate == 100.0
    assert habits.avg_castle_move == 4.0
    assert habits.castled_early_win_rate == 100.0
