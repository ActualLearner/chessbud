from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager

from backend.analysis.router import router as analysis_router
from backend.auth.router import router as auth_router
from backend.core.config import settings
from backend.core.database import init_db
from backend.data_sources.router import router as profile_router
from backend.feature_flags.router import router as feature_flags_router
from backend.insights.router import router as insights_router
from backend.openings.router import router as openings_router
from backend.puzzles.router import router as puzzles_router
from backend.scouting.router import router as scouting_router
from backend.sparring.router import router as sparring_router
from backend.sparring.router import ws_router as sparring_ws_router
from backend.study.router import router as study_router
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from starlette.middleware.sessions import SessionMiddleware
from uvicorn.middleware.proxy_headers import ProxyHeadersMiddleware  # type: ignore[import-untyped]


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    # Ensure all tables exist on every startup (idempotent create_all).
    init_db()
    yield


app = FastAPI(
    title="ChessBud API",
    version="0.1.0",
    openapi_url="/openapi.json",
    lifespan=lifespan,
)

# Trust X-Forwarded-Proto from reverse proxies
# so request.url_for() generates https:// OAuth callback URLs
app.add_middleware(ProxyHeadersMiddleware, trusted_hosts="*")  # type: ignore[arg-type]

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.add_middleware(
    SessionMiddleware,
    secret_key=settings.jwt_secret,
    same_site="none",
    https_only=True,
)

app.include_router(auth_router)
app.include_router(profile_router)
app.include_router(feature_flags_router)
app.include_router(analysis_router)
app.include_router(insights_router)
app.include_router(openings_router)
app.include_router(puzzles_router)
app.include_router(scouting_router)
app.include_router(sparring_router)
app.include_router(sparring_ws_router)
app.include_router(study_router)


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}
