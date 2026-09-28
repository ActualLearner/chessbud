from datetime import UTC, datetime, timedelta

import pytest
from backend.auth.jwt_codec import JWTError, decode_jwt, encode_jwt


def test_encode_and_decode_roundtrip() -> None:
    exp = datetime.now(UTC) + timedelta(minutes=5)
    token = encode_jwt({"sub": "player-123", "exp": exp}, "top-secret")
    decoded = decode_jwt(token, "top-secret", algorithms=["HS256"])
    assert decoded["sub"] == "player-123"
    assert isinstance(decoded["exp"], int)


def test_rejects_tampered_payload_or_wrong_secret() -> None:
    token = encode_jwt({"sub": "player-123"}, "secret-a")
    with pytest.raises(JWTError):
        decode_jwt(token, "secret-b", algorithms=["HS256"])

    parts = token.split(".")
    tampered = f"{parts[0]}.{parts[1]}x.{parts[2]}"
    with pytest.raises(JWTError):
        decode_jwt(tampered, "secret-a", algorithms=["HS256"])


def test_rejects_expired_and_disallowed_algorithm() -> None:
    expired = encode_jwt(
        {"sub": "player-123", "exp": datetime.now(UTC) - timedelta(seconds=10)},
        "secret-a",
    )
    with pytest.raises(JWTError, match="expired"):
        decode_jwt(expired, "secret-a", algorithms=["HS256"])

    hs512 = encode_jwt({"sub": "player-123"}, "secret-a", algorithm="HS512")
    with pytest.raises(JWTError, match="not allowed"):
        decode_jwt(hs512, "secret-a", algorithms=["HS256"])
