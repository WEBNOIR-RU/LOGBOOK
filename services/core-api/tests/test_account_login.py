"""Unit tests for account login generation."""

from __future__ import annotations

import re

from core_api.auth.account_login import (
    LOGIN_ALPHABET,
    LOGIN_PREFIX,
    LOGIN_RANDOM_LENGTH,
    generate_account_login,
    is_valid_account_login,
)

LOGIN_RE = re.compile(
    rf"^{re.escape(LOGIN_PREFIX)}[{re.escape(LOGIN_ALPHABET)}]{{{LOGIN_RANDOM_LENGTH}}}$"
)


def test_generate_account_login_format() -> None:
    login = generate_account_login()
    assert LOGIN_RE.fullmatch(login)
    assert login.startswith("LB_")
    assert len(login) == len(LOGIN_PREFIX) + LOGIN_RANDOM_LENGTH


def test_generate_account_login_is_unpredictable() -> None:
    samples = {generate_account_login() for _ in range(50)}
    assert len(samples) == 50


def test_generate_account_login_matches_constants() -> None:
    assert LOGIN_PREFIX == "LB_"
    assert LOGIN_RANDOM_LENGTH == 8
    assert set(LOGIN_ALPHABET) == set("ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789")


def test_is_valid_account_login_accepts_canonical() -> None:
    assert is_valid_account_login("LB_A7K2M9X4")
    assert is_valid_account_login(generate_account_login())


def test_is_valid_account_login_rejects_bad_values() -> None:
    assert not is_valid_account_login("lb00001")
    assert not is_valid_account_login("LB_SHORT")
    assert not is_valid_account_login("LB_a7k2m9x4")  # lowercase
    assert not is_valid_account_login("XX_A7K2M9X4")
    assert not is_valid_account_login("LB_A7K2M9X!")
