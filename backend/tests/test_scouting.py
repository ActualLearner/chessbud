from datetime import UTC, datetime
from unittest.mock import AsyncMock, patch

from backend.data_sources.models import PlayerColor
from backend.data_sources.parser import ParsedGameData
from fastapi.testclient import TestClient

FIXTURE_GAMES_5 = [
    ParsedGameData(
        external_id=f"game_{i}",
        pgn="1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 1-0",
        result="1-0",
        opening_eco="C50",
        opening_name="Italian Game",
        player_color=PlayerColor.white if i % 2 == 0 else PlayerColor.black,
        played_at=datetime.now(UTC),
    )
    for i in range(5)
]

FIXTURE_GAMES_25 = [
    ParsedGameData(
        external_id=f"game_25_{i}",
        pgn="1. e4 c5 2. Nf3 d6 3. d4 cxd4 1-0",
        result="1-0" if i % 3 != 0 else "0-1",
        opening_eco="B90",
        opening_name="Sicilian Defense: Najdorf Variation",
        player_color=PlayerColor.white if i % 2 == 0 else PlayerColor.black,
        played_at=datetime.now(UTC),
    )
    for i in range(25)
]


def test_scouting_report_flow_cache_and_confidence(client: TestClient) -> None:
    # 1. Register & login player
    client.post(
        "/api/auth/register",
        json={"email": "scoutplayer@example.com", "password": "securepassword"},
    )
    login_res = client.post(
        "/api/auth/login",
        json={"email": "scoutplayer@example.com", "password": "securepassword"},
    )
    headers = {"Authorization": f"Bearer {login_res.json()['access_token']}"}

    # 2. Scout opponent with 5 games (low confidence)
    with patch(
        "backend.data_sources.clients.chessdotcom.ChessDotComClient.fetch_games",
        new_callable=AsyncMock,
        return_value=FIXTURE_GAMES_5,
    ) as mock_fetch:
        post_res = client.post(
            "/api/scouting",
            headers=headers,
            json={"username": "GrandmasterX", "platform": "chessdotcom"},
        )
        assert post_res.status_code == 200
        report_id = post_res.json()["report_id"]
        assert mock_fetch.call_count == 1

        # GET /api/scouting/{id}
        get_res = client.get(f"/api/scouting/{report_id}", headers=headers)
        assert get_res.status_code == 200
        data = get_res.json()

        # Assert confidence_score is low for 5 games
        assert data["confidence_score"] == "low"
        report = data["report"]
        assert report["scouted_username"] == "GrandmasterX"
        assert report["scouted_platform"] == "chessdotcom"
        assert report["total_games"] == 5

        # Assert opening repertoire has at least one entry
        white_rep = report["repertoire"]["white"]
        black_rep = report["repertoire"]["black"]
        assert len(white_rep) + len(black_rep) >= 1
        assert white_rep[0]["eco"] == "C50"
        assert white_rep[0]["name"] == "Italian Game"

        # Assert matchup summary string exists
        assert isinstance(report["matchup_summary"], str)
        assert len(report["matchup_summary"]) > 0

        # 3. Second POST for same username within TTL -> assert cache hit (no new external API call)
        post_res2 = client.post(
            "/api/scouting",
            headers=headers,
            json={"username": "GrandmasterX", "platform": "chessdotcom"},
        )
        assert post_res2.status_code == 200
        assert post_res2.json()["report_id"] == report_id
        # mock_fetch should still be 1 (cache hit!)
        assert mock_fetch.call_count == 1


def test_scouting_lichess_moderate_confidence(client: TestClient) -> None:
    client.post(
        "/api/auth/register",
        json={"email": "scoutplayer2@example.com", "password": "securepassword"},
    )
    login_res = client.post(
        "/api/auth/login",
        json={"email": "scoutplayer2@example.com", "password": "securepassword"},
    )
    headers = {"Authorization": f"Bearer {login_res.json()['access_token']}"}

    with patch(
        "backend.data_sources.clients.lichess.LichessClient.fetch_games",
        new_callable=AsyncMock,
        return_value=FIXTURE_GAMES_25,
    ):
        post_res = client.post(
            "/api/scouting",
            headers=headers,
            json={"username": "LichessMaster", "platform": "lichess"},
        )
        assert post_res.status_code == 200
        report_id = post_res.json()["report_id"]

        get_res = client.get(f"/api/scouting/{report_id}", headers=headers)
        assert get_res.status_code == 200
        data = get_res.json()
        assert data["confidence_score"] == "moderate"
        assert data["report"]["total_games"] == 25
        assert len(data["report"]["repertoire"]["white"]) > 0


def test_scouted_player_with_3_games_receives_low_confidence_score(client: TestClient) -> None:
    client.post(
        "/api/auth/register",
        json={"email": "scout3games@example.com", "password": "securepassword"},
    )
    login_res = client.post(
        "/api/auth/login",
        json={"email": "scout3games@example.com", "password": "securepassword"},
    )
    headers = {"Authorization": f"Bearer {login_res.json()['access_token']}"}

    fixture_3 = [
        ParsedGameData(
            external_id=f"g3_{i}",
            pgn="1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 1-0",
            result="1-0",
            opening_eco="C50",
            opening_name="Italian Game",
            player_color=PlayerColor.white,
            played_at=datetime.now(UTC),
        )
        for i in range(3)
    ]

    with patch(
        "backend.data_sources.clients.chessdotcom.ChessDotComClient.fetch_games",
        new_callable=AsyncMock,
        return_value=fixture_3,
    ):
        post_res = client.post(
            "/api/scouting",
            headers=headers,
            json={"username": "ThreeGamePlayer", "platform": "chessdotcom"},
        )
        assert post_res.status_code == 200
        report_id = post_res.json()["report_id"]

        get_res = client.get(f"/api/scouting/{report_id}", headers=headers)
        assert get_res.status_code == 200
        data = get_res.json()
        assert data["confidence_score"] == "low"
        assert data["report"]["total_games"] == 3


def test_scouted_player_with_50_games_receives_moderate_confidence_score(
    client: TestClient,
) -> None:
    client.post(
        "/api/auth/register",
        json={"email": "scout50games@example.com", "password": "securepassword"},
    )
    login_res = client.post(
        "/api/auth/login",
        json={"email": "scout50games@example.com", "password": "securepassword"},
    )
    headers = {"Authorization": f"Bearer {login_res.json()['access_token']}"}

    fixture_50 = [
        ParsedGameData(
            external_id=f"g50_{i}",
            pgn="1. d4 d5 2. c4 e6 3. Nc3 Nf6 1-0",
            result="1-0",
            opening_eco="D30",
            opening_name="Queen's Gambit Declined",
            player_color=PlayerColor.white,
            played_at=datetime.now(UTC),
        )
        for i in range(50)
    ]

    with patch(
        "backend.data_sources.clients.chessdotcom.ChessDotComClient.fetch_games",
        new_callable=AsyncMock,
        return_value=fixture_50,
    ):
        post_res = client.post(
            "/api/scouting",
            headers=headers,
            json={"username": "FiftyGamePlayer", "platform": "chessdotcom"},
        )
        assert post_res.status_code == 200
        report_id = post_res.json()["report_id"]

        get_res = client.get(f"/api/scouting/{report_id}", headers=headers)
        assert get_res.status_code == 200
        data = get_res.json()
        assert data["confidence_score"] == "moderate"
        assert data["report"]["total_games"] == 50


def test_second_request_for_same_scouted_username_within_ttl_hits_cache(
    client: TestClient,
) -> None:
    client.post(
        "/api/auth/register",
        json={"email": "scoutcache@example.com", "password": "securepassword"},
    )
    login_res = client.post(
        "/api/auth/login",
        json={"email": "scoutcache@example.com", "password": "securepassword"},
    )
    headers = {"Authorization": f"Bearer {login_res.json()['access_token']}"}

    with patch(
        "backend.data_sources.clients.lichess.LichessClient.fetch_games",
        new_callable=AsyncMock,
        return_value=FIXTURE_GAMES_5,
    ) as mock_fetch:
        # Initial request: invokes external API
        res1 = client.post(
            "/api/scouting",
            headers=headers,
            json={"username": "CachedOpponent", "platform": "lichess"},
        )
        assert res1.status_code == 200
        first_report_id = res1.json()["report_id"]
        assert mock_fetch.call_count == 1

        # Second request within TTL: returns cached report without calling API again
        res2 = client.post(
            "/api/scouting",
            headers=headers,
            json={"username": "CachedOpponent", "platform": "lichess"},
        )
        assert res2.status_code == 200
        assert res2.json()["report_id"] == first_report_id
        assert mock_fetch.call_count == 1

