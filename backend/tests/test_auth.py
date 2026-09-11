from typing import Annotated, Any

import httpx
from backend.auth.deps import get_current_player
from backend.main import app
from backend.players.models import Player
from fastapi import APIRouter, Depends
from fastapi.testclient import TestClient


def test_register_and_login(client: TestClient) -> None:
    # Register
    resp: httpx.Response = client.post(
        "/api/auth/register", json={"email": "test@example.com", "password": "pass"}
    )
    assert resp.status_code == 200
    data: dict[str, Any] = resp.json()
    assert "access_token" in data
    assert data["player"]["email"] == "test@example.com"

    # Duplicate register
    resp2: httpx.Response = client.post(
        "/api/auth/register", json={"email": "test@example.com", "password": "pass"}
    )
    assert resp2.status_code == 409

    # Login correct
    resp3: httpx.Response = client.post(
        "/api/auth/login", json={"email": "test@example.com", "password": "pass"}
    )
    assert resp3.status_code == 200

    # Login incorrect password
    resp4: httpx.Response = client.post(
        "/api/auth/login", json={"email": "test@example.com", "password": "wrong"}
    )
    assert resp4.status_code == 401

    # Login incorrect email
    resp5: httpx.Response = client.post(
        "/api/auth/login", json={"email": "wrong@example.com", "password": "pass"}
    )
    assert resp5.status_code == 401


def test_protected_route(client: TestClient) -> None:
    router = APIRouter()

    @router.get("/api/auth/me")
    def me(player: Annotated[Player, Depends(get_current_player)]) -> dict[str, str]:
        return {"email": player.email}

    app.include_router(router)

    # without token
    resp: httpx.Response = client.get("/api/auth/me")
    assert resp.status_code == 401

    # with token
    client.post("/api/auth/register", json={"email": "test2@example.com", "password": "pass"})
    login_resp: httpx.Response = client.post(
        "/api/auth/login", json={"email": "test2@example.com", "password": "pass"}
    )
    token: str = login_resp.json()["access_token"]

    resp_ok: httpx.Response = client.get(
        "/api/auth/me", headers={"Authorization": f"Bearer {token}"}
    )
    assert resp_ok.status_code == 200
    assert resp_ok.json()["email"] == "test2@example.com"


def test_oauth_endpoints(client: TestClient) -> None:
    # Just checking they don't 404 or 500 without args
    resp: httpx.Response = client.get("/api/auth/oauth/google", follow_redirects=False)
    assert resp.status_code in [302, 303, 307]

    resp_cb: httpx.Response = client.get("/api/auth/oauth/google/callback")
    assert resp_cb.status_code == 400
