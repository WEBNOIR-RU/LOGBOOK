"""Unit tests for password hashing / JWT helpers."""

from core_api.auth.security import (
    create_access_token,
    decode_token,
    hash_password,
    verify_password,
)
from core_api.settings import Settings


def test_password_roundtrip() -> None:
    hashed = hash_password("Secret123!")
    assert hashed.startswith("$2b$")
    assert verify_password("Secret123!", hashed)
    assert not verify_password("wrong", hashed)


def test_access_token_roundtrip() -> None:
    settings = Settings(jwt_secret="test-secret-for-unit-tests-only")
    token, jti = create_access_token(user_id=42, session_id=99, settings=settings)
    payload = decode_token(token, settings)
    assert payload["sub"] == "42"
    assert payload["type"] == "access"
    assert payload["jti"] == jti
    assert payload["sid"] == 99
