"""Tests for feature flags, profile game detail/analysis/export, sync, and list endpoints."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime
from unittest.mock import AsyncMock, patch

from backend.core import database
from backend.data_sources.models import DataSource, DataSourceType, Game, PlayerColor
from backend.data_sources.parser import ParsedGameData
from backend.players.models import Player
from fastapi.testclient import TestClient
from sqlmodel import Session, select


def _auth_headers(client: TestClient) -> tuple[dict[str, str], str]:
    email = f"games_{uuid.uuid4().hex[:8]}@example.com"
    reg = client.post("/api/auth/register", json={"email": email, "password": "S3cret!pass"})
    assert reg.status_code == 200
    token = str(reg.json()["access_token"])
    return {"Authorization": f"Bearer {token}"}, email


def test_feature_flags_endpoint(client: TestClient) -> None:
    res = client.get("/api/features")
    assert res.status_code == 200
    data = res.json()
    assert data["mid_game_prompting"] is True
    assert data["hint_tier_4"] is True
    assert data["opponent_scouting"] is True
    assert data["data_export"] is True
    assert data["full_insights"] is True
    assert data["advanced_data_source_selector"] is True


def test_profile_games_list_detail_analysis_and_export(client: TestClient) -> None:
    headers, email = _auth_headers(client)

    with Session(database.engine) as db_sess:
        player = db_sess.exec(select(Player).where(Player.email == email)).first()
        assert player is not None
        g = Game(
            player_id=player.id,
            external_id="g-review-1",
            pgn=(
                '[White "Hero"][Black "Villain"][WhiteElo "1580"][ECO "C20"]'
                '[Opening "King\'s Pawn Game"][Result "1-0"]\n\n'
                "1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0"
            ),
            result="1-0",
            opening_eco="C20",
            opening_name="King's Pawn Game",
            player_color=PlayerColor.white,
            player_elo=1580,
            played_at=datetime.now(UTC),
        )
        db_sess.add(g)
        db_sess.commit()
        db_sess.refresh(g)
        game_id = str(g.id)

    # Profile exposes calibrated ELO & total games
    prof = client.get("/api/profile", headers=headers)
    assert prof.status_code == 200
    assert prof.json()["estimated_elo"] == 1580
    assert prof.json()["total_games"] == 1

    # Games summary list
    games_res = client.get("/api/profile/games", headers=headers)
    assert games_res.status_code == 200
    games_list = games_res.json()
    assert len(games_list) == 1
    assert games_list[0]["id"] == game_id
    assert games_list[0]["move_count"] == 4

    # Game detail includes SAN list + tactical motifs
    det_res = client.get(f"/api/profile/games/{game_id}", headers=headers)
    assert det_res.status_code == 200
    det = det_res.json()
    assert det["moves"][0] == "e4"
    assert det["moves"][-1] == "Qxf7#"
    assert isinstance(det["tactical_motifs"], dict)

    # Game analysis returns evaluated plies and accuracy
    with patch("backend.data_sources.router.engine_service.stockfish_path", None):
        ana_res = client.get(f"/api/profile/games/{game_id}/analysis", headers=headers)
    assert ana_res.status_code == 200
    ana = ana_res.json()
    assert ana["game_id"] == game_id
    assert len(ana["moves"]) == 7
    assert 0.0 <= ana["accuracy_white"] <= 100.0

    # Export requires auth & returns PGN
    unauth_exp = client.get("/api/profile/export")
    assert unauth_exp.status_code == 401
    exp_res = client.get("/api/profile/export", headers=headers)
    assert exp_res.status_code == 200
    assert "Qxf7#" in exp_res.text


def test_source_resync_and_scouting_and_sparring_lists(client: TestClient) -> None:
    headers, email = _auth_headers(client)

    with Session(database.engine) as db_sess:
        player = db_sess.exec(select(Player).where(Player.email == email)).first()
        assert player is not None
        ds = DataSource(
            player_id=player.id,
            type=DataSourceType.lichess,
            username="hikaru_test",
            last_synced_at=datetime.now(UTC),
        )
        db_sess.add(ds)
        db_sess.commit()
        db_sess.refresh(ds)
        ds_id = str(ds.id)

    mock_parsed = ParsedGameData(
        external_id="sync_g1",
        pgn='[White "hikaru_test"][Black "opp"][Result "1-0"]\n\n1. e4 e5 1-0',
        result="1-0",
        opening_eco="C20",
        opening_name="King's Pawn",
        player_color=PlayerColor.white,
        played_at=datetime.now(UTC),
        player_elo=2100,
        moves_san=["e4", "e5"],
    )
    with patch(
        "backend.data_sources.clients.lichess.LichessClient.fetch_games",
        new_callable=AsyncMock,
        return_value=[mock_parsed],
    ):
        sync_res = client.post(f"/api/profile/sources/{ds_id}/sync", headers=headers)
        assert sync_res.status_code == 200
        assert sync_res.json()["status"] == "importing"

        scout_post = client.post(
            "/api/scouting",
            json={"username": "hikaru_test", "platform": "lichess"},
            headers=headers,
        )
        assert scout_post.status_code == 200

    scout_list = client.get("/api/scouting", headers=headers)
    assert scout_list.status_code == 200
    assert len(scout_list.json()) == 1
    assert scout_list.json()[0]["scouted_username"] == "hikaru_test"

    # Openings include Repertoire Branch drills
    openings = client.get("/api/sparring/openings").json()
    branches = [op for op in openings if op.get("is_branch")]
    assert len(branches) >= 3
    first_branch = branches[0]

    sess_res = client.post(
        "/api/sparring/sessions",
        headers=headers,
        json={
            "mode": "opening_drill",
            "player_color": "white",
            "relative_difficulty": 0,
            "opening": first_branch,
        },
    )
    assert sess_res.status_code == 201
    sess_id = sess_res.json()["session_id"]
    assert sess_res.json()["director_bias"]["opening_variations"] == first_branch["variations"]

    list_res = client.get("/api/sparring/sessions", headers=headers)
    assert list_res.status_code == 200
    assert any(row["id"] == sess_id for row in list_res.json())


def test_sparring_rest_action_fallback(client: TestClient) -> None:
    """Verify HTTP REST action endpoint mirrors WS sparring protocol for serverless hosts."""
    headers, _ = _auth_headers(client)
    create_res = client.post(
        "/api/sparring/sessions",
        headers=headers,
        json={
            "mode": "freeform",
            "player_color": "white",
            "mid_game_prompting_enabled": True,
        },
    )
    assert create_res.status_code == 201
    sess_id = create_res.json()["session_id"]

    init_res = client.post(
        f"/api/sparring/sessions/{sess_id}/action",
        headers=headers,
        json={"type": "init"},
    )
    assert init_res.status_code == 200
    assert init_res.json()["events"][0]["type"] == "init"

    hint_res = client.post(
        f"/api/sparring/sessions/{sess_id}/action",
        headers=headers,
        json={"type": "hint_request", "current_ply_tier": 0},
    )
    assert hint_res.status_code == 200
    assert hint_res.json()["events"][0]["type"] == "hint"
    assert hint_res.json()["events"][0]["tier"] == 1

    with patch("backend.sparring.router.engine_service.stockfish_path", None):
        mv_res = client.post(
            f"/api/sparring/sessions/{sess_id}/action",
            headers=headers,
            json={"type": "move", "san": "e4"},
        )
    assert mv_res.status_code == 200
    events = mv_res.json()["events"]
    assert len(events) == 2
    assert events[0]["san"] == "e4"
    assert events[1]["type"] == "move"

    resign_res = client.post(
        f"/api/sparring/sessions/{sess_id}/action",
        headers=headers,
        json={"type": "resign"},
    )
    assert resign_res.status_code == 200
    assert resign_res.json()["events"][0]["type"] == "game_over"
    assert resign_res.json()["events"][0]["result"] == "0-1"
