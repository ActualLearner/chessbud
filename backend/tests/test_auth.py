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
    from unittest.mock import AsyncMock, patch

    from starlette.responses import RedirectResponse

    mock_oauth_client = AsyncMock()
    mock_oauth_client.authorize_redirect = AsyncMock(
        return_value=RedirectResponse(
            url="https://accounts.google.com/o/oauth2/v2/auth?client_id=mock",
            status_code=307,
        )
    )

    with patch("backend.auth.router.oauth.create_client", return_value=mock_oauth_client):
        resp: httpx.Response = client.get("/api/auth/oauth/google", follow_redirects=False)
        assert resp.status_code in [302, 303, 307]

    resp_cb: httpx.Response = client.get("/api/auth/oauth/google/callback")
    assert resp_cb.status_code == 400



def test_register_with_invalid_email_format_returns_422(client: TestClient) -> None:
    resp: httpx.Response = client.post(
        "/api/auth/register",
        json={"email": "not-a-valid-email", "password": "validpassword123"},
    )
    assert resp.status_code == 422


def test_register_with_empty_password_returns_422(client: TestClient) -> None:
    resp: httpx.Response = client.post(
        "/api/auth/register",
        json={"email": "valid_user@example.com", "password": ""},
    )
    assert resp.status_code == 422


def test_protected_route_rejects_missing_authorization_header(client: TestClient) -> None:
    resp: httpx.Response = client.get("/api/profile")
    assert resp.status_code == 401
    detail = resp.json()["detail"]
    assert "Not authenticated" in detail or "credentials" in detail.lower()


def test_protected_route_rejects_malformed_jwt_token(client: TestClient) -> None:
    resp: httpx.Response = client.get(
        "/api/profile",
        headers={"Authorization": "Bearer this-is-not-a-valid-jwt-token"},
    )
    assert resp.status_code == 401
    assert "credentials" in resp.json()["detail"].lower()


def test_protected_route_rejects_expired_jwt_token(client: TestClient) -> None:
    import uuid
    from datetime import timedelta

    from backend.auth.security import create_access_token

    expired_token = create_access_token(subject=uuid.uuid4(), expires_delta=timedelta(seconds=-60))
    resp: httpx.Response = client.get(
        "/api/profile",
        headers={"Authorization": f"Bearer {expired_token}"},
    )
    assert resp.status_code == 401
    assert "credentials" in resp.json()["detail"].lower()


def test_login_with_non_existent_user_returns_401_without_user_enumeration(
    client: TestClient,
) -> None:
    # First register a real player
    client.post(
        "/api/auth/register",
        json={"email": "existing_user@example.com", "password": "correct_password"},
    )

    # Attempt login with wrong password for existing user
    wrong_pwd_resp: httpx.Response = client.post(
        "/api/auth/login",
        json={"email": "existing_user@example.com", "password": "wrong_password"},
    )
    assert wrong_pwd_resp.status_code == 401
    wrong_pwd_detail = wrong_pwd_resp.json()["detail"]

    # Attempt login for non-existent user
    no_user_resp: httpx.Response = client.post(
        "/api/auth/login",
        json={"email": "non_existent_user@example.com", "password": "any_password"},
    )
    assert no_user_resp.status_code == 401
    no_user_detail = no_user_resp.json()["detail"]

    # Both error messages must be identical to avoid user enumeration
    assert wrong_pwd_detail == no_user_detail
    assert no_user_detail == "Incorrect email or password"


