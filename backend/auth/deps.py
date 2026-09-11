import uuid
from typing import Annotated

from backend.core.config import settings
from backend.core.database import get_session
from backend.players.models import Player
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from jose import JWTError, jwt
from sqlmodel import Session

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login")


def get_current_player(
    token: Annotated[str, Depends(oauth2_scheme)], session: Annotated[Session, Depends(get_session)]
) -> Player:
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, settings.jwt_secret, algorithms=[settings.jwt_algorithm])
        player_id: str | None = payload.get("sub")
        if player_id is None:
            raise credentials_exception
    except JWTError:
        raise credentials_exception from None

    try:
        parsed_id = uuid.UUID(player_id)
    except ValueError:
        raise credentials_exception from None

    player = session.get(Player, parsed_id)
    if player is None:
        raise credentials_exception
    return player
