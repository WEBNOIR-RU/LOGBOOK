"""Unit tests for folder_access helpers."""

from __future__ import annotations

from types import SimpleNamespace

from core_api.folder_access import (
    ROLE_MEMBER,
    ROLE_OWNER,
    folder_is_shared,
    folder_visibility,
    member_role_slug,
    user_display_name,
)


def test_user_display_name_full() -> None:
    user = SimpleNamespace(name="Анна", surname="Ким", login="LB_ANNA")
    assert user_display_name(user) == "Анна Ким"  # type: ignore[arg-type]


def test_user_display_name_falls_back_to_login() -> None:
    user = SimpleNamespace(name=None, surname="", login="LB_ONLY")
    assert user_display_name(user) == "LB_ONLY"  # type: ignore[arg-type]


def test_member_role_slug() -> None:
    assert member_role_slug(ROLE_OWNER) == "owner"
    assert member_role_slug(ROLE_MEMBER) == "member"
    assert member_role_slug(3) == "member"


def test_folder_visibility_private_and_shared() -> None:
    owner_only = [SimpleNamespace(role_id=ROLE_OWNER)]
    with_member = [
        SimpleNamespace(role_id=ROLE_OWNER),
        SimpleNamespace(role_id=ROLE_MEMBER),
    ]
    assert folder_visibility(owner_only) == "private"  # type: ignore[arg-type]
    assert folder_visibility(with_member) == "shared"  # type: ignore[arg-type]
    assert folder_is_shared(owner_only) is False  # type: ignore[arg-type]
    assert folder_is_shared(with_member) is True  # type: ignore[arg-type]
