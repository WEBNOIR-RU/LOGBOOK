"""Password hashing and JWT helpers."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

import bcrypt
from jose import JWTError, jwt

from core_api.settings import Settings


def hash_password(password: str) -> str:
    """Hash a plaintext password with bcrypt ($2b$)."""
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(password: str, password_hash: str) -> bool:
    """Return True when password matches a bcrypt hash."""
    try:
        return bcrypt.checkpw(
            password.encode("utf-8"),
            password_hash.encode("utf-8"),
        )
    except (ValueError, TypeError):
        return False


def _encode(payload: dict[str, Any], settings: Settings) -> str:
    return jwt.encode(payload, settings.jwt_secret, algorithm=settings.jwt_algorithm)


def create_access_token(
    *,
    user_id: int,
    settings: Settings,
    session_id: int | None = None,
) -> tuple[str, str]:
    """Create a short-lived access JWT; returns (token, jti)."""
    jti = str(uuid.uuid4())
    now = datetime.now(UTC)
    exp = now + timedelta(minutes=settings.jwt_access_ttl_minutes)
    payload: dict[str, Any] = {
        "sub": str(user_id),
        "type": "access",
        "jti": jti,
        "iat": int(now.timestamp()),
        "exp": int(exp.timestamp()),
    }
    if session_id is not None:
        payload["sid"] = session_id
    token = _encode(payload, settings)
    return token, jti


def create_refresh_token(
    *,
    user_id: int,
    settings: Settings,
    session_id: int | None = None,
) -> tuple[str, str]:
    """Create a long-lived refresh JWT; returns (token, jti)."""
    jti = str(uuid.uuid4())
    now = datetime.now(UTC)
    exp = now + timedelta(days=settings.jwt_refresh_ttl_days)
    payload: dict[str, Any] = {
        "sub": str(user_id),
        "type": "refresh",
        "jti": jti,
        "iat": int(now.timestamp()),
        "exp": int(exp.timestamp()),
    }
    if session_id is not None:
        payload["sid"] = session_id
    token = _encode(payload, settings)
    return token, jti


def decode_token(token: str, settings: Settings) -> dict[str, Any]:
    """Decode and validate a JWT; raises JWTError on failure."""
    payload = jwt.decode(
        token,
        settings.jwt_secret,
        algorithms=[settings.jwt_algorithm],
    )
    if not isinstance(payload, dict):
        raise JWTError("invalid payload")
    return payload
