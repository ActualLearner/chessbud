import secrets
import time
from typing import Annotated, Any, cast

from authlib.integrations.starlette_client import OAuth, OAuthError
from backend.auth.jwt_codec import decode_jwt, encode_jwt
from backend.auth.schemas import AuthResponse, LoginRequest, RegisterRequest
from backend.auth.security import create_access_token, get_password_hash, verify_password
from backend.core.config import settings
from backend.core.database import get_session
from backend.players.models import OAuthAccount, Player, PlayerPublic
from fastapi import APIRouter, Depends, HTTPException, status
from sqlmodel import Session, select
from starlette.requests import Request
from starlette.responses import RedirectResponse, Response

router = APIRouter(prefix="/api/auth", tags=["auth"])

oauth: Any = OAuth()
oauth.register(
    name="google",
    client_id=settings.google_client_id,
    client_secret=settings.google_client_secret,
    server_metadata_url="https://accounts.google.com/.well-known/openid-configuration",
    client_kwargs={"scope": "openid email profile"},
)
oauth.register(
    name="github",
    client_id=settings.github_client_id,
    client_secret=settings.github_client_secret,
    access_token_url="https://github.com/login/oauth/access_token",
    authorize_url="https://github.com/login/oauth/authorize",
    api_base_url="https://api.github.com/",
    client_kwargs={"scope": "user:email"},
)


@router.post("/register", response_model=AuthResponse)
def register(
    req: RegisterRequest, session: Annotated[Session, Depends(get_session)]
) -> AuthResponse:
    existing = session.exec(select(Player).where(Player.email == req.email)).first()
    if existing:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email already registered")

    player = Player(email=req.email, password_hash=get_password_hash(req.password))
    session.add(player)
    session.commit()
    session.refresh(player)

    access_token = create_access_token(subject=player.id)
    return AuthResponse(
        access_token=access_token,
        player=PlayerPublic(
            id=player.id,
            email=player.email,
            created_at=player.created_at,
            onboarding_dismissed=player.onboarding_dismissed,
        ),
    )


@router.post("/login", response_model=AuthResponse)
def login(req: LoginRequest, session: Annotated[Session, Depends(get_session)]) -> AuthResponse:
    player = session.exec(select(Player).where(Player.email == req.email)).first()
    if not player or not player.password_hash:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Incorrect email or password"
        )
    if not verify_password(req.password, player.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Incorrect email or password"
        )

    access_token = create_access_token(subject=player.id)
    return AuthResponse(
        access_token=access_token,
        player=PlayerPublic(
            id=player.id,
            email=player.email,
            created_at=player.created_at,
            onboarding_dismissed=player.onboarding_dismissed,
        ),
    )


@router.get("/oauth/{provider}")
async def oauth_login(provider: str, request: Request) -> RedirectResponse:
    client: Any = oauth.create_client(provider)
    if not client:
        raise HTTPException(status_code=404, detail="Provider not found")
    redirect_uri = str(request.url_for("oauth_callback", provider=provider))
    is_https = (
        "vercel.app" in redirect_uri
        or "azurewebsites.net" in redirect_uri
        or request.headers.get("x-forwarded-proto") == "https"
    )
    if is_https and redirect_uri.startswith("http://"):
        redirect_uri = redirect_uri.replace("http://", "https://", 1)
    nonce = secrets.token_urlsafe(16)
    state_payload = {
        "provider": provider,
        "nonce": nonce,
        "exp": int(time.time()) + 600,
    }
    signed_state = encode_jwt(state_payload, settings.jwt_secret, algorithm="HS256")
    res: RedirectResponse = await client.authorize_redirect(
        request, redirect_uri, state=signed_state, nonce=nonce
    )
    return res


@router.get("/oauth/{provider}/callback", response_model=AuthResponse)
async def oauth_callback(
    provider: str, request: Request, session: Annotated[Session, Depends(get_session)]
) -> Response | AuthResponse:
    client: Any = oauth.create_client(provider)
    if not client:
        raise HTTPException(status_code=404, detail="Provider not found")

    code = request.query_params.get("code")
    state_param = request.query_params.get("state")
    if request.query_params.get("error"):
        accept = request.headers.get("accept", "")
        if "text/html" in accept:
            return RedirectResponse(
                url=f"{settings.frontend_url}/login?error=cancelled",
                status_code=status.HTTP_302_FOUND,
            )
        raise HTTPException(
            status_code=400,
            detail=request.query_params.get("error_description", "OAuth error"),
        )

    if not code:
        accept = request.headers.get("accept", "")
        if "text/html" in accept:
            return RedirectResponse(
                url=f"{settings.frontend_url}/login?error=missing_code",
                status_code=status.HTTP_302_FOUND,
            )
        raise HTTPException(status_code=400, detail="Invalid OAuth state or token")

    # If the session cookie was dropped across domains, recover state from signed JWT
    if state_param:
        session_key = f"_state_{provider}_{state_param}"
        if not request.session.get(session_key):
            try:
                decoded = decode_jwt(state_param, settings.jwt_secret, algorithms=["HS256"])
                if decoded.get("provider") == provider:
                    redirect_uri = str(request.url_for("oauth_callback", provider=provider))
                    is_https = (
                        "azurewebsites.net" in redirect_uri
                        or request.headers.get("x-forwarded-proto") == "https"
                    )
                    if is_https and redirect_uri.startswith("http://"):
                        redirect_uri = redirect_uri.replace("http://", "https://", 1)
                    request.session[session_key] = {
                        "data": {
                            "redirect_uri": redirect_uri,
                            "nonce": decoded.get("nonce"),
                        }
                    }
            except Exception:
                pass

    try:
        token = await client.authorize_access_token(request)
    except OAuthError:
        accept = request.headers.get("accept", "")
        if "text/html" in accept:
            return RedirectResponse(
                url=f"{settings.frontend_url}/login?error=invalid_oauth_state",
                status_code=status.HTTP_302_FOUND,
            )
        raise HTTPException(status_code=400, detail="Invalid OAuth state or token") from None

    email: str | None = None
    provider_user_id: str = ""
    if provider == "google":
        user_info = cast(dict[str, Any], token.get("userinfo") or {})
        if not user_info:
            raise HTTPException(status_code=400, detail="Could not get user info")
        email = cast(str | None, user_info.get("email"))
        provider_user_id = str(user_info.get("sub", ""))
    elif provider == "github":
        resp: Any = await client.get("user", token=token)
        user_info = cast(dict[str, Any], resp.json())
        provider_user_id = str(user_info.get("id", ""))

        # Get email
        emails_resp: Any = await client.get("user/emails", token=token)
        emails = cast(list[dict[str, Any]], emails_resp.json())
        email = next((str(e["email"]) for e in emails if e.get("primary")), None)
    else:
        raise HTTPException(status_code=400, detail="Unsupported provider")

    if not email:
        raise HTTPException(status_code=400, detail="Email not provided by OAuth provider")

    try:
        # Check if oauth account exists
        oauth_acc = session.exec(
            select(OAuthAccount)
            .where(OAuthAccount.provider == provider)
            .where(OAuthAccount.provider_user_id == provider_user_id)
        ).first()

        if oauth_acc:
            player = session.get(Player, oauth_acc.player_id)
            if not player:
                raise HTTPException(status_code=500, detail="Player data missing")
        else:
            # Check if player exists by email
            player = session.exec(select(Player).where(Player.email == email)).first()
            if not player:
                player = Player(email=email)
                session.add(player)
                session.commit()
                session.refresh(player)

            # Link account
            oauth_acc = OAuthAccount(
                player_id=player.id, provider=provider, provider_user_id=provider_user_id
            )
            session.add(oauth_acc)
            session.commit()
    except HTTPException:
        raise
    except Exception:
        accept = request.headers.get("accept", "")
        if "text/html" in accept:
            return RedirectResponse(
                url=f"{settings.frontend_url}/login?error=server_error",
                status_code=status.HTTP_302_FOUND,
            )
        raise HTTPException(
            status_code=500, detail="Internal server error during sign-in"
        ) from None

    access_token = create_access_token(subject=player.id)

    accept = request.headers.get("accept", "")
    if "text/html" in accept:
        redirect_target = (
            f"{settings.frontend_url}/login?token={access_token}&email={player.email}&id={player.id}"
        )
        return RedirectResponse(url=redirect_target, status_code=status.HTTP_302_FOUND)

    return AuthResponse(
        access_token=access_token,
        player=PlayerPublic(
            id=player.id,
            email=player.email,
            created_at=player.created_at,
            onboarding_dismissed=player.onboarding_dismissed,
        ),
    )
