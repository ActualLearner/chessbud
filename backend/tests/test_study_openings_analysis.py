"""Tests for Opening Move Tree & Traps, 7-Day Study Plan, and Analysis Sandbox APIs."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime
from unittest.mock import patch

import chess
from backend.core import database
from backend.data_sources.models import Game, PlayerColor
from backend.players.models import Player
from fastapi.testclient import TestClient
from sqlmodel import Session, select


def _auth(client: TestClient) -> tuple[dict[str, str], str]:
    email = f"study_{uuid.uuid4().hex[:8]}@example.com"
    res = client.post("/api/auth/register", json={"email": email, "password": "S3cret!pass"})
    assert res.status_code == 200
    return {"Authorization": f"Bearer {res.json()['access_token']}"}, email


def test_opening_tree_aggregates_player_games_and_traps(client: TestClient) -> None:
    headers, email = _auth(client)

    with Session(database.engine) as db_sess:
        player = db_sess.exec(select(Player).where(Player.email == email)).first()
        assert player is not None
        db_sess.add(
            Game(
                player_id=player.id,
                external_id="tree-1",
                pgn='[White "Hero"][Result "1-0"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 1-0',
                result="1-0",
                opening_eco="C50",
                opening_name="Italian Game",
                player_color=PlayerColor.white,
                played_at=datetime.now(UTC),
            )
        )
        db_sess.commit()

    tree_start = client.get("/api/openings/tree", headers=headers)
    assert tree_start.status_code == 200
    data = tree_start.json()
    e4_entry = next(m for m in data["moves"] if m["san"] == "e4")
    assert e4_entry["games"] == 1
    assert e4_entry["win_rate"] == 100.0
    assert e4_entry["is_theory"] is True

    traps = client.get("/api/openings/traps").json()
    assert len(traps) >= 6
    assert all(len(t["moves"]) > 0 for t in traps)


def test_study_plan_generation_toggle_and_refresh(client: TestClient) -> None:
    headers, _ = _auth(client)

    plan_res = client.get("/api/study/plan", headers=headers)
    assert plan_res.status_code == 200
    plan = plan_res.json()
    assert len(plan["tasks"]) == 7
    assert plan["level"] == 1
    assert plan["total_xp"] == 0

    first_task = plan["tasks"][0]
    toggle = client.post(f"/api/study/tasks/{first_task['id']}/toggle", headers=headers)
    assert toggle.status_code == 200
    toggled = toggle.json()
    assert toggled["task"]["completed"] is True
    assert toggled["total_xp"] == first_task["xp_reward"]
    assert toggled["streak_days"] >= 1

    refreshed = client.post("/api/study/refresh", headers=headers)
    assert refreshed.status_code == 200
    assert len(refreshed.json()["tasks"]) == 7
    assert refreshed.json()["total_xp"] == first_task["xp_reward"]


def test_analysis_evaluate_and_pgn_endpoints(client: TestClient) -> None:
    headers, _ = _auth(client)

    with patch("backend.analysis.router.engine_service.stockfish_path", None):
        eval_res = client.post(
            "/api/analysis/evaluate",
            headers=headers,
            json={"fen": chess.STARTING_FEN, "multipv": 3},
        )
    assert eval_res.status_code == 200
    ev = eval_res.json()
    assert len(ev["lines"]) == 3
    assert ev["best_move"] is not None

    bad_eval = client.post(
        "/api/analysis/evaluate",
        headers=headers,
        json={"fen": "bad-fen"},
    )
    assert bad_eval.status_code == 400

    with patch("backend.analysis.router.engine_service.stockfish_path", None):
        pgn_res = client.post(
            "/api/analysis/pgn",
            headers=headers,
            json={"pgn": '[White "A"][Black "B"][Result "0-1"]\n\n1. f3 e5 2. g4 Qh4# 0-1'},
        )
    assert pgn_res.status_code == 200
    ana = pgn_res.json()
    assert len(ana["moves"]) == 4
    assert ana["moves"][-1]["san"] == "Qh4#"
