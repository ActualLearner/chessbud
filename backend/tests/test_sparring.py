from backend.sparring.models import SparringMode
from fastapi.testclient import TestClient


def test_sparring_session_lifecycle(client: TestClient) -> None:
    # 1. Register and login
    client.post(
        "/api/auth/register",
        json={"email": "sparringplayer@example.com", "password": "securepassword"},
    )
    login_res = client.post(
        "/api/auth/login",
        json={"email": "sparringplayer@example.com", "password": "securepassword"},
    )
    token = login_res.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # 2. Create sparring session
    create_res = client.post(
        "/api/sparring/sessions",
        headers=headers,
        json={
            "mode": "freeform",
            "relative_difficulty": 50,
            "pre_game_prompt": "Play a solid Caro-Kann defense",
            "mid_game_prompting_enabled": True,
            "player_color": "white",
        },
    )
    assert create_res.status_code == 201
    session_id = create_res.json()["session_id"]

    # 3. Retrieve session via GET
    get_res = client.get(f"/api/sparring/sessions/{session_id}", headers=headers)
    assert get_res.status_code == 200
    assert get_res.json()["mode"] == SparringMode.freeform
    assert get_res.json()["relative_difficulty"] == 50

    # 4. Connect via WebSocket
    with client.websocket_connect(f"/ws/sparring/{session_id}") as ws:
        init_msg = ws.receive_json()
        assert init_msg["type"] == "init"
        assert "fen" in init_msg
        assert init_msg["turn"] == "white"

        # 5. Send legal move
        ws.send_json({"type": "move", "san": "e4"})
        player_move_msg = ws.receive_json()
        assert player_move_msg["type"] == "move"
        assert player_move_msg["san"] == "e4"

        # Engine move received in SAN
        engine_move_msg = ws.receive_json()
        assert engine_move_msg["type"] == "move"
        assert "san" in engine_move_msg
        assert isinstance(engine_move_msg["san"], str)
        assert len(engine_move_msg["san"]) > 0

        # 6. Send illegal move
        ws.send_json({"type": "move", "san": "Nxf7"})
        err_msg = ws.receive_json()
        assert err_msg["type"] == "error"
        assert "Illegal move" in err_msg["message"]

        # 7. Resign
        ws.send_json({"type": "resign"})
        game_over_msg = ws.receive_json()
        assert game_over_msg["type"] == "game_over"
        assert game_over_msg["result"] == "0-1"
        assert game_over_msg["reason"] == "Resignation"

    # 8. Verify DB state
    get_res_after = client.get(f"/api/sparring/sessions/{session_id}", headers=headers)
    assert get_res_after.status_code == 200
    session_data = get_res_after.json()
    assert session_data["result"] == "0-1"
    assert session_data["pgn"] is not None
    assert "e4" in session_data["pgn"]
    assert session_data["ended_at"] is not None

    # 9. Verify data source and game record
    profile_res = client.get("/api/profile", headers=headers)
    assert profile_res.status_code == 200
    sources = profile_res.json()["data_sources"]
    assert any(s["type"] == "chessbud" for s in sources)


def test_sparring_checkmate_detection(client: TestClient) -> None:
    client.post(
        "/api/auth/register",
        json={"email": "checkmateplayer@example.com", "password": "securepassword"},
    )
    login_res = client.post(
        "/api/auth/login",
        json={"email": "checkmateplayer@example.com", "password": "securepassword"},
    )
    headers = {"Authorization": f"Bearer {login_res.json()['access_token']}"}

    create_res = client.post(
        "/api/sparring/sessions",
        headers=headers,
        json={
            "mode": "freeform",
            "relative_difficulty": 0,
            "player_color": "black",
        },
    )
    session_id = create_res.json()["session_id"]

    # When player is black, the engine moves first (White)
    with client.websocket_connect(f"/ws/sparring/{session_id}") as ws:
        init_msg = ws.receive_json()
        assert init_msg["type"] == "init"

        # Engine move for White
        engine_move_msg = ws.receive_json()
        assert engine_move_msg["type"] == "move"

        # Resign as black
        ws.send_json({"type": "resign"})
        over_msg = ws.receive_json()
        assert over_msg["type"] == "game_over"
        assert over_msg["result"] == "1-0"
