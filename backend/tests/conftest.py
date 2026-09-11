from collections.abc import Generator

import pytest
from backend.core.database import get_session
from backend.main import app
from fastapi.testclient import TestClient
from sqlmodel import Session, SQLModel, create_engine
from sqlmodel.pool import StaticPool


@pytest.fixture(name="client")
def client_fixture() -> Generator[TestClient, None, None]:
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    SQLModel.metadata.create_all(engine)

    def get_session_override() -> Generator[Session, None, None]:
        with Session(engine) as session:
            yield session

    app.dependency_overrides[get_session] = get_session_override
    import backend.core.database

    original_engine = backend.core.database.engine
    backend.core.database.engine = engine

    with TestClient(app) as client:
        yield client

    backend.core.database.engine = original_engine
    app.dependency_overrides.clear()
    SQLModel.metadata.drop_all(engine)
