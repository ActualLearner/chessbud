import uuid

import pytest
from fastapi.testclient import TestClient


def _auth_headers(client: TestClient, email: str) -> dict[str, str]:
    client.post("/api/auth/register", json={"email": email, "password": "securepassword"})
    token = client.post(
        "/api/auth/login", json={"email": email, "password": "securepassword"}
    ).json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def _create(client: TestClient, headers: dict[str, str], player_color: str = "white") -> str:
    res = client.post(
        "/api/sparring/sessions",
        headers=headers,
        json={
            "mode": "freeform",
            "relative_difficulty": 0,
            "mid_game_prompting_enabled": False,
            "player_color": player_color,
        },
    )
    return str(res.json()["session_id"])


def test_game_over_event_links_to_saved_game(client: TestClient) -> None:
    headers = _auth_headers(client, "review-link@example.com")
    session_id = _create(client, headers)

    with client.websocket_connect(f"/ws/sparring/{session_id}") as ws:
        assert ws.receive_json()["type"] == "init"
        ws.send_json({"type": "move", "san": "e4"})
        ws.receive_json()
        ws.receive_json()
        ws.send_json({"type": "resign"})
        event = ws.receive_json()

    assert event["type"] == "game_over"
    game_id = event["game_id"]
    uuid.UUID(game_id)

    games = client.get("/api/profile/games", headers=headers, params={"limit": 10}).json()
    assert game_id in {str(g["id"]) for g in games}


def test_reopening_a_finished_session_includes_game_id(client: TestClient) -> None:
    headers = _auth_headers(client, "review-reopen@example.com")
    session_id = _create(client, headers)
    action = f"/api/sparring/sessions/{session_id}/action"

    client.post(action, headers=headers, json={"type": "init"})
    resign_event = client.post(action, headers=headers, json={"type": "resign"}).json()["events"][0]

    init_event = client.post(action, headers=headers, json={"type": "init"}).json()["events"][0]
    assert init_event["type"] == "game_over"
    assert init_event["reason"] == "Game ended"
    assert init_event["game_id"] == resign_event["game_id"]


@pytest.mark.parametrize(("player_color", "result"), [("white", "0-1"), ("black", "1-0")])
def test_timeout_loses_the_game(client: TestClient, player_color: str, result: str) -> None:
    headers = _auth_headers(client, "timeout@example.com")
    session_id = _create(client, headers, player_color)
    action = f"/api/sparring/sessions/{session_id}/action"
    client.post(action, headers=headers, json={"type": "init"})
    if player_color == "white":
        client.post(action, headers=headers, json={"type": "move", "san": "e4"})

    event = client.post(action, headers=headers, json={"type": "timeout"}).json()["events"][0]
    assert event["type"] == "game_over"
    assert event["result"] == result
    assert event["reason"] == "Lost on time"
    assert "game_id" in event

    detail = client.get(f"/api/sparring/sessions/{session_id}", headers=headers).json()
    assert detail["result"] == result
    assert '[Termination "time forfeit"]' in detail["pgn"]

    # A repeated timeout must refer to the same saved game.
    repeated = client.post(action, headers=headers, json={"type": "timeout"}).json()["events"][0]
    assert repeated["game_id"] == event["game_id"]
    assert repeated["result"] == result


def test_timeout_is_a_draw_when_engine_cannot_mate(client: TestClient) -> None:
    headers = _auth_headers(client, "timeout-draw@example.com")
    res = client.post(
        "/api/sparring/sessions",
        headers=headers,
        json={
            "mode": "freeform",
            "relative_difficulty": 0,
            "mid_game_prompting_enabled": False,
            "player_color": "white",
            # White (player) has a rook; Black (engine) has a lone king.
            "initial_fen": "4k3/8/8/8/8/8/8/R3K3 w - - 0 50",
        },
    )
    session_id = res.json()["session_id"]
    action = f"/api/sparring/sessions/{session_id}/action"
    client.post(action, headers=headers, json={"type": "init"})

    event = client.post(action, headers=headers, json={"type": "timeout"}).json()["events"][0]
    assert event["result"] == "1/2-1/2"
    assert event["reason"] == "Timeout vs insufficient material"


@pytest.mark.parametrize(
    ("initial_fen", "result", "reason"),
    [
        (None, "0-1", "Lost on time"),
        ("4k3/8/8/8/8/8/8/R3K3 w - - 0 50", "1/2-1/2", "Timeout vs insufficient material"),
    ],
)
def test_websocket_timeout_saves_the_result(
    client: TestClient, initial_fen: str | None, result: str, reason: str
) -> None:
    headers = _auth_headers(client, "ws-timeout@example.com")
    response = client.post(
        "/api/sparring/sessions",
        headers=headers,
        json={
            "mode": "freeform",
            "relative_difficulty": 0,
            "mid_game_prompting_enabled": False,
            "player_color": "white",
            "initial_fen": initial_fen,
        },
    )
    session_id = response.json()["session_id"]
    with client.websocket_connect(f"/ws/sparring/{session_id}") as ws:
        assert ws.receive_json()["type"] == "init"
        ws.send_json({"type": "timeout"})
        event = ws.receive_json()

    assert event["type"] == "game_over"
    assert event["result"] == result
    assert event["reason"] == reason
    uuid.UUID(event["game_id"])
    detail = client.get(f"/api/sparring/sessions/{session_id}", headers=headers).json()
    assert detail["result"] == result
    assert '[Termination "time forfeit"]' in detail["pgn"]
