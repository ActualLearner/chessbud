import uuid

from fastapi.testclient import TestClient


def _auth_headers(client: TestClient, email: str) -> dict[str, str]:
    client.post("/api/auth/register", json={"email": email, "password": "securepassword"})
    token = client.post(
        "/api/auth/login", json={"email": email, "password": "securepassword"}
    ).json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def _create(client: TestClient, headers: dict[str, str]) -> str:
    res = client.post(
        "/api/sparring/sessions",
        headers=headers,
        json={
            "mode": "freeform",
            "relative_difficulty": 0,
            "mid_game_prompting_enabled": False,
            "player_color": "white",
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
