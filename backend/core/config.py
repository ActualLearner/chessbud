import os

from pydantic_settings import BaseSettings, SettingsConfigDict


def _default_database_url() -> str:
    env_url = (
        os.environ.get("DATABASE_URL")
        or os.environ.get("POSTGRES_URL")
        or os.environ.get("POSTGRES_PRISMA_URL")
    )
    if env_url:
        return env_url
    if os.environ.get("VERCEL"):
        return "sqlite:////tmp/chessbud.db"
    return "postgresql+psycopg://localhost/chessbud"


def normalize_database_url(url: str) -> str:
    if url.startswith("postgres://"):
        return "postgresql+psycopg://" + url[len("postgres://") :]
    if url.startswith("postgresql://"):
        return "postgresql+psycopg://" + url[len("postgresql://") :]
    return url


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8")

    database_url: str = _default_database_url()
    jwt_secret: str = "change-me-in-production"
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 60 * 24 * 7  # 7 days
    google_client_id: str = ""
    google_client_secret: str = ""
    github_client_id: str = ""
    github_client_secret: str = ""
    gemini_api_key: str = ""
    cors_origins: list[str] = [
        "http://localhost:5173",
        "https://chessbud.vercel.app",
        "https://chessbud-actuallearners-projects.vercel.app",
        "https://frontend-rho-murex-z4hqiuzy40.vercel.app",
    ]
    stockfish_path: str = ""
    maia_weights_path: str = ""
    frontend_url: str = "https://chessbud.vercel.app"


settings = Settings()
