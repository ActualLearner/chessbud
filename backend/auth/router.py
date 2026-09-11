from typing import Annotated, Any, cast

from authlib.integrations.starlette_client import OAuth, OAuthError
from backend.auth.schemas import AuthResponse, LoginRequest, RegisterRequest
from backend.auth.security import create_access_token, get_password_hash, verify_password
from backend.core.config import settings
from backend.core.database import get_session
from backend.players.models import OAuthAccount, Player, PlayerPublic
from fastapi import APIRouter, Depends, HTTPException, status
from sqlmodel import Session, select
from starlette.requests import Request
from starlette.responses import RedirectResponse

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
    redirect_uri = request.url_for("oauth_callback", provider=provider)
    res: RedirectResponse = await client.authorize_redirect(request, str(redirect_uri))
    return res


@router.get("/oauth/{provider}/callback", response_model=AuthResponse)
async def oauth_callback(
    provider: str, request: Request, session: Annotated[Session, Depends(get_session)]
) -> AuthResponse:
    client: Any = oauth.create_client(provider)
    if not client:
        raise HTTPException(status_code=404, detail="Provider not found")

    try:
        token = await client.authorize_access_token(request)
    except OAuthError:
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
