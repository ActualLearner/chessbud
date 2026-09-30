import os
from collections.abc import Generator

from backend.core.config import normalize_database_url, settings
from sqlmodel import Session, SQLModel, create_engine

_db_url = normalize_database_url(settings.database_url)
_connect_args = {"check_same_thread": False} if _db_url.startswith("sqlite") else {}

engine = create_engine(_db_url, echo=False, connect_args=_connect_args)
_initialized_serverless = False


def init_db() -> None:
    SQLModel.metadata.create_all(engine)


def get_session() -> Generator[Session, None, None]:
    global _initialized_serverless
    if os.environ.get("VERCEL") and not _initialized_serverless:
        init_db()
        _initialized_serverless = True
    with Session(engine) as session:
        yield session
