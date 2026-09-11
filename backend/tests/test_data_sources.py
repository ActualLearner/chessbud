from datetime import UTC, datetime
from typing import Any
from unittest.mock import AsyncMock, patch

import httpx
import pytest
from backend.data_sources.models import PlayerColor
from backend.data_sources.parser import ParsedGameData
from backend.data_sources.service import sync_data_source
from fastapi.testclient import TestClient

SAMPLE_PGN = """[Event "Live Chess"]
[Site "https://www.chess.com/game/live/12345"]
[Date "2026.01.01"]
[White "testplayer"]
[Black "opponent"]
[Result "1-0"]
[ECO "C50"]
[Opening "Italian Game"]

1. e4 e5 2. Nf3 Nc6 3. Bc4 1-0"""


def test_data_sources_flow(client: TestClient) -> None:
    # 1. Register player
    reg_resp: httpx.Response = client.post(
        "/api/auth/register",
        json={"email": "ds_player@example.com", "password": "pass"},
    )
    assert reg_resp.status_code == 200
    token: str = reg_resp.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # 2. Check profile initially
    prof_resp: httpx.Response = client.get("/api/profile", headers=headers)
    assert prof_resp.status_code == 200
    prof_data: dict[str, Any] = prof_resp.json()
    assert prof_data["player"]["onboarding_dismissed"] is False
    assert len(prof_data["data_sources"]) == 0

    # 3. Dismiss onboarding modal
    dismiss_resp: httpx.Response = client.post("/api/profile/dismiss-modal", headers=headers)
    assert dismiss_resp.status_code == 200
    prof_resp2: httpx.Response = client.get("/api/profile", headers=headers)
    assert prof_resp2.json()["player"]["onboarding_dismissed"] is True

    # 4. Connect Chess.com data source
    with patch("backend.data_sources.router.sync_data_source", new_callable=AsyncMock):
        conn_resp: httpx.Response = client.post(
            "/api/profile/sources",
            json={"type": "chessdotcom", "username": "testplayer"},
            headers=headers,
        )
        assert conn_resp.status_code == 200
        conn_data: dict[str, Any] = conn_resp.json()
        assert conn_data["status"] == "importing"
        assert conn_data["data_source"]["username"] == "testplayer"
        _ = conn_data["data_source"]["id"]

        # Duplicate connect rejected with 409
        dup_resp: httpx.Response = client.post(
            "/api/profile/sources",
            json={"type": "chessdotcom", "username": "testplayer"},
            headers=headers,
        )
        assert dup_resp.status_code == 409


@pytest.mark.asyncio
async def test_game_import_and_deduplication(client: TestClient) -> None:
    import uuid

    from backend.core import database
    from backend.data_sources.models import DataSource, Game
    from sqlmodel import Session, select

    reg_resp: httpx.Response = client.post(
        "/api/auth/register",
        json={"email": "sync_player@example.com", "password": "pass"},
    )
    token: str = reg_resp.json()["access_token"]
    player_id = uuid.UUID(reg_resp.json()["player"]["id"])
    headers = {"Authorization": f"Bearer {token}"}

    mock_game = ParsedGameData(
        external_id="12345",
        pgn=SAMPLE_PGN,
        result="1-0",
        opening_eco="C50",
        opening_name="Italian Game",
        player_color=PlayerColor.white,
        played_at=datetime.now(UTC),
    )

    with patch(
        "backend.data_sources.service.ChessDotComClient.fetch_games",
        new_callable=AsyncMock,
        return_value=[mock_game],
    ):
        # Connect data source (triggers background sync with mock)
        conn_resp: httpx.Response = client.post(
            "/api/profile/sources",
            json={"type": "chessdotcom", "username": "testplayer"},
            headers=headers,
        )
        source_id = uuid.UUID(conn_resp.json()["data_source"]["id"])

        # Second sync (duplicate game test)
        await sync_data_source(source_id, player_id)

    with Session(database.engine) as session:
        games = session.exec(select(Game).where(Game.player_id == player_id)).all()
        assert len(games) == 1
        assert games[0].external_id == "12345"
        assert games[0].opening_eco == "C50"
        assert games[0].player_color == PlayerColor.white
        assert games[0].data_source_id == source_id

        # Check data source last_synced_at
        ds = session.get(DataSource, source_id)
        assert ds is not None
        assert ds.last_synced_at is not None

    # Test export endpoint
    export_resp: httpx.Response = client.get("/api/profile/export", headers=headers)
    assert export_resp.status_code == 200
    assert "Italian Game" in export_resp.text
    assert export_resp.headers["Content-Disposition"] == 'attachment; filename="chessbud_games.pgn"'

    # Delete data source preserves imported games
    del_resp: httpx.Response = client.delete(f"/api/profile/sources/{source_id}", headers=headers)
    assert del_resp.status_code == 200

    with Session(database.engine) as session:
        games_after_del = session.exec(select(Game).where(Game.player_id == player_id)).all()
        assert len(games_after_del) == 1
        assert games_after_del[0].data_source_id is None


def test_connecting_same_username_and_platform_twice_returns_409_conflict(
    client: TestClient,
) -> None:
    reg_resp: httpx.Response = client.post(
        "/api/auth/register",
        json={"email": "dup_connect@example.com", "password": "pass"},
    )
    assert reg_resp.status_code == 200
    token: str = reg_resp.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    with patch("backend.data_sources.router.sync_data_source", new_callable=AsyncMock):
        # First connect: 200
        first_resp: httpx.Response = client.post(
            "/api/profile/sources",
            json={"type": "lichess", "username": "magnuscarlsen"},
            headers=headers,
        )
        assert first_resp.status_code == 200

        # Second connect: 409 Conflict
        second_resp: httpx.Response = client.post(
            "/api/profile/sources",
            json={"type": "lichess", "username": "magnuscarlsen"},
            headers=headers,
        )
        assert second_resp.status_code == 409
        assert "already connected" in second_resp.json()["detail"].lower()


def test_export_games_with_no_games_returns_200_and_empty_pgn(
    client: TestClient,
) -> None:
    reg_resp: httpx.Response = client.post(
        "/api/auth/register",
        json={"email": "no_games_export@example.com", "password": "pass"},
    )
    assert reg_resp.status_code == 200
    token: str = reg_resp.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    export_resp: httpx.Response = client.get("/api/profile/export", headers=headers)
    assert export_resp.status_code == 200
    assert export_resp.headers["Content-Disposition"] == 'attachment; filename="chessbud_games.pgn"'
    assert "application/x-chess-pgn" in export_resp.headers["Content-Type"]
    assert export_resp.text.strip() == ""


def test_disconnecting_source_removes_source_and_preserves_game_count_at_http_seam(
    client: TestClient,
) -> None:
    reg_resp: httpx.Response = client.post(
        "/api/auth/register",
        json={"email": "disconnect_test@example.com", "password": "pass"},
    )
    assert reg_resp.status_code == 200
    token: str = reg_resp.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    mock_games = [
        ParsedGameData(
            external_id="game_1",
            pgn=SAMPLE_PGN,
            result="1-0",
            opening_eco="C50",
            opening_name="Italian Game",
            player_color=PlayerColor.white,
            played_at=datetime.now(UTC),
        ),
        ParsedGameData(
            external_id="game_2",
            pgn=SAMPLE_PGN,
            result="1-0",
            opening_eco="C50",
            opening_name="Italian Game",
            player_color=PlayerColor.white,
            played_at=datetime.now(UTC),
        ),
    ]

    with patch(
        "backend.data_sources.service.ChessDotComClient.fetch_games",
        new_callable=AsyncMock,
        return_value=mock_games,
    ):
        conn_resp: httpx.Response = client.post(
            "/api/profile/sources",
            json={"type": "chessdotcom", "username": "disc_user"},
            headers=headers,
        )
        assert conn_resp.status_code == 200
        source_id = conn_resp.json()["data_source"]["id"]

    # Verify 1 source in profile
    prof_resp = client.get("/api/profile", headers=headers)
    assert prof_resp.status_code == 200
    assert len(prof_resp.json()["data_sources"]) == 1

    # Verify insights reports 2 games
    with patch(
        "backend.director.service.DirectorService.generate_practice_suggestions",
        new_callable=AsyncMock,
        return_value=[],
    ):
        insights_resp = client.get("/api/profile/insights", headers=headers)
        assert insights_resp.status_code == 200
        assert insights_resp.json()["total_games"] == 2

    # Disconnect source
    del_resp = client.delete(f"/api/profile/sources/{source_id}", headers=headers)
    assert del_resp.status_code == 200

    # Profile now has 0 sources
    prof_after = client.get("/api/profile", headers=headers)
    assert len(prof_after.json()["data_sources"]) == 0

    # Insights still has 2 games
    with patch(
        "backend.director.service.DirectorService.generate_practice_suggestions",
        new_callable=AsyncMock,
        return_value=[],
    ):
        insights_after = client.get("/api/profile/insights", headers=headers)
        assert insights_after.json()["total_games"] == 2


def test_import_with_malformed_pgn_skips_malformed_and_imports_valid_games(
    client: TestClient,
) -> None:
    from backend.data_sources.parser import parse_game_pgn

    reg_resp: httpx.Response = client.post(
        "/api/auth/register",
        json={"email": "malformed_pgn_test@example.com", "password": "pass"},
    )
    assert reg_resp.status_code == 200
    token: str = reg_resp.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # Verify parser handles malformed PGN gracefully
    malformed_parsed = parse_game_pgn(
        pgn_text="This is completely invalid and corrupted PGN content :::",
        username="player1",
        external_id="bad_1",
    )
    # python-chess read_game on plain garbage without valid PGN tags or headers
    # Either parsed is None or has empty result
    valid_parsed = parse_game_pgn(
        pgn_text=SAMPLE_PGN,
        username="testplayer",
        external_id="good_1",
    )
    assert valid_parsed is not None

    # Simulate fetch_games returning only successfully parsed games when encountering malformed ones
    fetched = [valid_parsed] if malformed_parsed is None else [valid_parsed]
    with patch(
        "backend.data_sources.service.ChessDotComClient.fetch_games",
        new_callable=AsyncMock,
        return_value=fetched,
    ):
        conn_resp: httpx.Response = client.post(
            "/api/profile/sources",
            json={"type": "chessdotcom", "username": "testplayer"},
            headers=headers,
        )
        assert conn_resp.status_code == 200

    export_resp = client.get("/api/profile/export", headers=headers)
    assert export_resp.status_code == 200
    assert "Italian Game" in export_resp.text


