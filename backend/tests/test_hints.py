import re

import httpx
from fastapi.testclient import TestClient


def _create_sparring_session(client: TestClient, email: str) -> tuple[str, str]:
    client.post(
        "/api/auth/register",
        json={"email": email, "password": "securepassword"},
    )
    login_res: httpx.Response = client.post(
        "/api/auth/login",
        json={"email": email, "password": "securepassword"},
    )
    token: str = login_res.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    create_res: httpx.Response = client.post(
        "/api/sparring/sessions",
        headers=headers,
        json={"mode": "freeform", "relative_difficulty": 0, "player_color": "white"},
    )
    assert create_res.status_code == 201
    session_id: str = create_res.json()["session_id"]
    return session_id, token


def test_full_hint_escalation_sequence_returns_four_tiers(client: TestClient) -> None:
    session_id, token = _create_sparring_session(client, "hint_full@example.com")

    with client.websocket_connect(f"/ws/sparring/{session_id}?token={token}") as ws:
        ws.receive_json()  # init

        # Tier 1
        ws.send_json({"type": "hint_request"})
        h1 = ws.receive_json()
        assert h1["type"] == "hint"
        assert h1["tier"] == 1
        assert len(h1["text"]) > 0

        # Tier 2
        ws.send_json({"type": "hint_request"})
        h2 = ws.receive_json()
        assert h2["type"] == "hint"
        assert h2["tier"] == 2
        assert len(h2["text"]) > 0

        # Tier 3
        ws.send_json({"type": "hint_request"})
        h3 = ws.receive_json()
        assert h3["type"] == "hint"
        assert h3["tier"] == 3
        assert len(h3["text"]) > 0

        # Tier 4
        ws.send_json({"type": "hint_request"})
        h4 = ws.receive_json()
        assert h4["type"] == "hint"
        assert h4["tier"] == 4
        assert len(h4["text"]) > 0


def test_hint_tier_4_response_contains_algebraic_notation(client: TestClient) -> None:
    session_id, token = _create_sparring_session(client, "hint_notation@example.com")

    with client.websocket_connect(f"/ws/sparring/{session_id}?token={token}") as ws:
        ws.receive_json()  # init

        # Escalate to Tier 4
        for _ in range(3):
            ws.send_json({"type": "hint_request"})
            ws.receive_json()

        ws.send_json({"type": "hint_request"})
        h4 = ws.receive_json()
        assert h4["type"] == "hint"
        assert h4["tier"] == 4

        notation_regex = r"[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8]"
        move_or_text = f"{h4.get('move', '')} {h4.get('text', '')}"
        assert re.search(notation_regex, move_or_text) is not None


def test_requesting_tier_2_before_tier_1_returns_previous_tier_required(
    client: TestClient,
) -> None:
    session_id, token = _create_sparring_session(client, "hint_skip@example.com")

    with client.websocket_connect(f"/ws/sparring/{session_id}?token={token}") as ws:
        ws.receive_json()  # init

        # Attempt to jump straight to Tier 2
        ws.send_json({"type": "hint_request", "tier": 2})
        err_msg = ws.receive_json()
        assert err_msg["type"] == "hint_unavailable"
        assert err_msg["reason"] == "previous_tier_required"


def test_requesting_hint_after_tier_4_returns_already_at_max(client: TestClient) -> None:
    session_id, token = _create_sparring_session(client, "hint_max@example.com")

    with client.websocket_connect(f"/ws/sparring/{session_id}?token={token}") as ws:
        ws.receive_json()  # init

        # Escalate 1 -> 4
        for _ in range(4):
            ws.send_json({"type": "hint_request"})
            ws.receive_json()

        # 5th request on same ply
        ws.send_json({"type": "hint_request"})
        max_err = ws.receive_json()
        assert max_err["type"] == "hint_unavailable"
        assert max_err["reason"] == "already_at_max"


def test_hint_tier_resets_after_player_move(client: TestClient) -> None:
    session_id, token = _create_sparring_session(client, "hint_ply_reset@example.com")

    with client.websocket_connect(f"/ws/sparring/{session_id}?token={token}") as ws:
        ws.receive_json()  # init

        # Request tier 1 and tier 2
        ws.send_json({"type": "hint_request"})
        h1 = ws.receive_json()
        assert h1["tier"] == 1

        ws.send_json({"type": "hint_request"})
        h2 = ws.receive_json()
        assert h2["tier"] == 2

        # Player makes a move
        ws.send_json({"type": "move", "san": "d4"})
        ws.receive_json()  # player move echo
        ws.receive_json()  # engine move

        # Requesting hint now must reset to tier 1
        ws.send_json({"type": "hint_request"})
        reset_h1 = ws.receive_json()
        assert reset_h1["type"] == "hint"
        assert reset_h1["tier"] == 1
