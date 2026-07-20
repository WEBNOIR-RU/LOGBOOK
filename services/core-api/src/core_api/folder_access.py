"""Folder membership helpers and role constants."""

from __future__ import annotations

from typing import Literal

from core_api.models import FolderMember, User

ROLE_OWNER = 1
ROLE_MEMBER = 2

FolderVisibility = Literal["private", "shared"]
FolderMemberRole = Literal["owner", "member"]


def user_display_name(user: User) -> str:
    """Build a short display name for a user."""
    given = (user.name or "").strip()
    surname = (user.surname or "").strip()
    full = f"{given} {surname}".strip()
    if full:
        return full
    return user.login


def member_role_slug(role_id: int) -> FolderMemberRole:
    """Map role_id to API slug (owner | member)."""
    if role_id == ROLE_OWNER:
        return "owner"
    return "member"


def folder_visibility(members: list[FolderMember]) -> FolderVisibility:
    """Shared when at least one non-owner member exists."""
    if any(member.role_id != ROLE_OWNER for member in members):
        return "shared"
    return "private"


def folder_is_shared(members: list[FolderMember]) -> bool:
    """Shared when at least one non-owner member exists."""
    return folder_visibility(members) == "shared"
