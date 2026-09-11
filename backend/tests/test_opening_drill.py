import httpx
from fastapi.testclient import TestClient


def test_opening_drill_defaults_mid_game_prompting_to_false(client: TestClient) -> None:
    # 1. Register player
    reg_resp: httpx.Response = client.post(
        "/api/auth/register",
        json={"email": "opening_defaults_player@example.com", "password": "securepassword"},
    )
    assert reg_resp.status_code == 200
    token: str = reg_resp.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # 2. Create opening drill session without specifying mid_game_prompting_enabled
    create_resp: httpx.Response = client.post(
        "/api/sparring/sessions",
        headers=headers,
        json={
            "mode": "opening_drill",
            "player_color": "white",
            "opening": {
                "eco": "C50",
                "name": "Italian Game",
                "pgn": "1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5",
            },
        },
    )
    assert create_resp.status_code == 201
    session_id = create_resp.json()["session_id"]

    # 3. Verify via GET /api/sparring/sessions/{session_id}
    get_resp: httpx.Response = client.get(f"/api/sparring/sessions/{session_id}", headers=headers)
    assert get_resp.status_code == 200
    assert get_resp.json()["mid_game_prompting_enabled"] is False


def test_opening_drill_board_starts_from_opening_fen(client: TestClient) -> None:
    # 1. Register player
    reg_resp: httpx.Response = client.post(
        "/api/auth/register",
        json={"email": "opening_fen_player@example.com", "password": "securepassword"},
    )
    assert reg_resp.status_code == 200
    token: str = reg_resp.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # 2. Literal expected FEN for Ruy Lopez, Berlin Defense (1. e4 e5 2. Nf3 Nc6 3. Bb5 Nf6)
    berlin_pgn = "1. e4 e5 2. Nf3 Nc6 3. Bb5 Nf6"
    expected_fen = "r1bqkb1r/pppp1ppp/2n2n2/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4"

    # 3. Create session
    create_resp: httpx.Response = client.post(
        "/api/sparring/sessions",
        headers=headers,
        json={
            "mode": "opening_drill",
            "player_color": "white",
            "opening": {
                "eco": "C65",
                "name": "Ruy Lopez: Berlin Defense",
                "pgn": berlin_pgn,
            },
        },
    )
    assert create_resp.status_code == 201
    session_id = create_resp.json()["session_id"]

    # 4. Connect to WebSocket and check initial board FEN and turn
    with client.websocket_connect(f"/ws/sparring/{session_id}?token={token}") as ws:
        init_msg = ws.receive_json()
        assert init_msg["type"] == "init"
        assert init_msg["fen"] == expected_fen
        assert init_msg["turn"] == "white"
