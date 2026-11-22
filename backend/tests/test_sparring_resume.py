from fastapi.testclient import TestClient


def _auth_headers(client: TestClient, email: str) -> dict[str, str]:
    client.post("/api/auth/register", json={"email": email, "password": "securepassword"})
    token = client.post(
        "/api/auth/login", json={"email": email, "password": "securepassword"}
    ).json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def _create(client: TestClient, headers: dict[str, str], **overrides: object) -> str:
    body: dict[str, object] = {
        "mode": "freeform",
        "relative_difficulty": 100,
        "pre_game_prompt": "Play the London",
        "mid_game_prompting_enabled": False,
        "player_color": "white",
    }
    body.update(overrides)
    res = client.post("/api/sparring/sessions", headers=headers, json=body)
    assert res.status_code == 201
    return str(res.json()["session_id"])


def test_list_filters_active_and_finished_sessions(client: TestClient) -> None:
    headers = _auth_headers(client, "resume@example.com")
    active_id = _create(client, headers)
    finished_id = _create(client, headers)

    action = f"/api/sparring/sessions/{active_id}/action"
    client.post(action, headers=headers, json={"type": "init"})
    client.post(action, headers=headers, json={"type": "move", "san": "d4"})

    finished_action = f"/api/sparring/sessions/{finished_id}/action"
    client.post(finished_action, headers=headers, json={"type": "init"})
    client.post(finished_action, headers=headers, json={"type": "resign"})

    active = client.get("/api/sparring/sessions?status=active", headers=headers).json()
    assert [s["id"] for s in active] == [active_id]
    assert active[0]["move_count"] == 2
    assert active[0]["current_fen"] is not None
    assert active[0]["current_fen"].split(" ")[1] == "w"

    finished = client.get("/api/sparring/sessions?status=finished", headers=headers).json()
    assert [s["id"] for s in finished] == [finished_id]
    assert finished[0]["result"] == "0-1"

    everything = client.get("/api/sparring/sessions", headers=headers).json()
    assert {s["id"] for s in everything} == {active_id, finished_id}


def test_list_rejects_unknown_status(client: TestClient) -> None:
    headers = _auth_headers(client, "resume-bad@example.com")
    res = client.get("/api/sparring/sessions?status=paused", headers=headers)
    assert res.status_code == 422

