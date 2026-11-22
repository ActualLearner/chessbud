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


def test_rematch_copies_settings(client: TestClient) -> None:
    headers = _auth_headers(client, "rematch@example.com")
    original_id = _create(client, headers)

    res = client.post(
        f"/api/sparring/sessions/{original_id}/rematch", headers=headers, json={}
    )
    assert res.status_code == 201
    new_id = res.json()["session_id"]
    assert new_id != original_id

    detail = client.get(f"/api/sparring/sessions/{new_id}", headers=headers).json()
    assert detail["player_color"] == "white"
    assert detail["relative_difficulty"] == 100
    assert detail["pre_game_prompt"] == "Play the London"
    assert detail["mid_game_prompting_enabled"] is False
    assert detail["result"] is None


def test_rematch_can_swap_colors(client: TestClient) -> None:
    headers = _auth_headers(client, "rematch-swap@example.com")
    original_id = _create(client, headers)
    res = client.post(
        f"/api/sparring/sessions/{original_id}/rematch",
        headers=headers,
        json={"swap_colors": True},
    )
    new_id = res.json()["session_id"]
    detail = client.get(f"/api/sparring/sessions/{new_id}", headers=headers).json()
    assert detail["player_color"] == "black"


def test_rematch_keeps_opening_drill(client: TestClient) -> None:
    headers = _auth_headers(client, "rematch-drill@example.com")
    original_id = _create(
        client,
        headers,
        mode="opening_drill",
        opening={"eco": "C50", "name": "Italian Game", "pgn": "1. e4 e5 2. Nf3 Nc6 3. Bc4"},
    )
    new_id = client.post(
        f"/api/sparring/sessions/{original_id}/rematch", headers=headers, json={}
    ).json()["session_id"]
    detail = client.get(f"/api/sparring/sessions/{new_id}", headers=headers).json()
    assert detail["mode"] == "opening_drill"
    assert detail["opening_eco"] == "C50"
    assert detail["opening_name"] == "Italian Game"


def test_rematch_of_someone_elses_session_is_404(client: TestClient) -> None:
    owner = _auth_headers(client, "owner@example.com")
    other = _auth_headers(client, "other@example.com")
    original_id = _create(client, owner)
    res = client.post(f"/api/sparring/sessions/{original_id}/rematch", headers=other, json={})
    assert res.status_code == 404
