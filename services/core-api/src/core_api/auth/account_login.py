"""Immutable account login generation (LB_ + random alphanumeric)."""

from __future__ import annotations

import secrets
import string

LOGIN_PREFIX = "LB_"
LOGIN_RANDOM_LENGTH = 8
LOGIN_ALPHABET = string.ascii_uppercase + string.digits
# 36^8 ≈ 2.8e12 — safe for 1M+ users with negligible collision risk


def generate_account_login() -> str:
    """Return a new unpredictable account login.

    Returns:
        Login string like ``LB_A7K2M9X4``.
    """
    suffix = "".join(secrets.choice(LOGIN_ALPHABET) for _ in range(LOGIN_RANDOM_LENGTH))
    return f"{LOGIN_PREFIX}{suffix}"


def is_valid_account_login(login: str) -> bool:
    """Return True if ``login`` matches the canonical account login format.

    Args:
        login: Candidate login string.

    Returns:
        Whether the value is a well-formed immutable account login.
    """
    if not login.startswith(LOGIN_PREFIX):
        return False
    suffix = login[len(LOGIN_PREFIX) :]
    if len(suffix) != LOGIN_RANDOM_LENGTH:
        return False
    return all(ch in LOGIN_ALPHABET for ch in suffix)
