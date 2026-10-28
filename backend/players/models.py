import uuid
from datetime import UTC, datetime

from sqlmodel import Field, SQLModel, UniqueConstraint


class PlayerBase(SQLModel):
    email: str = Field(unique=True, index=True)


class Player(PlayerBase, table=True):
    __tablename__ = "players"  # type: ignore[assignment]

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    password_hash: str | None = Field(default=None)
    created_at: datetime = Field(default_factory=lambda: datetime.now(UTC))
    onboarding_dismissed: bool = Field(default=False)


class PlayerPublic(PlayerBase):
    id: uuid.UUID
    created_at: datetime
    onboarding_dismissed: bool = False


class OAuthAccount(SQLModel, table=True):
    __tablename__ = "oauth_accounts"  # type: ignore[assignment]
    __table_args__ = (
        UniqueConstraint("provider", "provider_user_id", name="uq_oauth_provider_user_id"),
    )

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    player_id: uuid.UUID = Field(foreign_key="players.id")
    provider: str
    provider_user_id: str
