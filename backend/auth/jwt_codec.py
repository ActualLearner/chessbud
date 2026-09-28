from __future__ import annotations

import base64
import hashlib
import hmac
import json
from datetime import UTC, datetime
from typing import Any, cast

_HASH_ALGS = {
    "HS256": hashlib.sha256,
    "HS384": hashlib.sha384,
    "HS512": hashlib.sha512,
}


class JWTError(Exception):
    """Raised when a JWT fails structural, signature, or claim validation."""


def _b64url_encode(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def _b64url_decode(segment: str) -> bytes:
    padding = "=" * (-len(segment) % 4)
    try:
        return base64.urlsafe_b64decode((segment + padding).encode("ascii"))
    except Exception as exc:
        raise JWTError("Invalid base64url segment") from exc


def _normalize_claims(claims: dict[str, Any]) -> dict[str, Any]:
    out: dict[str, Any] = {}
    for key, val in claims.items():
        if isinstance(val, datetime):
            dt = val if val.tzinfo is not None else val.replace(tzinfo=UTC)
            out[key] = int(dt.timestamp())
        else:
            out[key] = val
    return out


def encode_jwt(
    claims: dict[str, Any],
    secret: str,
    algorithm: str = "HS256",
) -> str:
    """Encode and HMAC-sign a JWT payload according to RFC 7519."""
    hash_fn = _HASH_ALGS.get(algorithm)
    if hash_fn is None:
        raise JWTError(f"Unsupported JWT algorithm: {algorithm}")

    header = {"alg": algorithm, "typ": "JWT"}
    header_b64 = _b64url_encode(
        json.dumps(header, separators=(",", ":"), sort_keys=True).encode("utf-8")
    )
    payload_b64 = _b64url_encode(
        json.dumps(_normalize_claims(claims), separators=(",", ":"), sort_keys=True).encode(
            "utf-8"
        )
    )
    signing_input = f"{header_b64}.{payload_b64}".encode("ascii")
    sig = hmac.new(secret.encode("utf-8"), signing_input, hash_fn).digest()
    return f"{header_b64}.{payload_b64}.{_b64url_encode(sig)}"


def decode_jwt(
    token: str,
    secret: str,
    algorithms: list[str] | tuple[str, ...] = ("HS256",),
) -> dict[str, Any]:
    """Decode and verify an HMAC-signed JWT token."""
    parts = token.split(".")
    if len(parts) != 3:
        raise JWTError("Not enough segments")

    header_b64, payload_b64, sig_b64 = parts
    try:
        header_raw = json.loads(_b64url_decode(header_b64).decode("utf-8"))
        payload_raw = json.loads(_b64url_decode(payload_b64).decode("utf-8"))
    except JWTError:
        raise
    except Exception as exc:
        raise JWTError("Invalid JSON in token") from exc

    if not isinstance(header_raw, dict) or not isinstance(payload_raw, dict):
        raise JWTError("Invalid token structure")

    header = cast(dict[str, Any], header_raw)
    payload = cast(dict[str, Any], payload_raw)

    alg = str(header.get("alg", ""))
    if alg not in algorithms or alg not in _HASH_ALGS:
        raise JWTError(f"Algorithm {alg!r} not allowed")

    hash_fn = _HASH_ALGS[alg]
    signing_input = f"{header_b64}.{payload_b64}".encode("ascii")
    expected_sig = hmac.new(secret.encode("utf-8"), signing_input, hash_fn).digest()
    actual_sig = _b64url_decode(sig_b64)
    if not hmac.compare_digest(expected_sig, actual_sig):
        raise JWTError("Signature verification failed")

    now_ts = datetime.now(UTC).timestamp()
    if "exp" in payload:
        exp_val = payload["exp"]
        if not isinstance(exp_val, (int, float)) or float(exp_val) < now_ts:
            raise JWTError("Signature has expired")
    if "nbf" in payload:
        nbf_val = payload["nbf"]
        if not isinstance(nbf_val, (int, float)) or float(nbf_val) > now_ts:
            raise JWTError("Token not yet valid")

    return payload
