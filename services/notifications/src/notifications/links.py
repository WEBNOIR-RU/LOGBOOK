"""Build public app deep-links for email CTAs."""

from __future__ import annotations

from urllib.parse import urlencode


def _join(base: str, path: str) -> str:
    return f"{base.rstrip('/')}/{path.lstrip('/')}"


def folder_invite_accept_url(
    public_app_url: str,
    *,
    folder_id: int,
    notification_id: int,
) -> str:
    """URL that opens the folder and accepts the invite after login."""
    query = urlencode({"invite": notification_id, "action": "accept"})
    return f"{_join(public_app_url, f'folder/{folder_id}')}?{query}"


def folder_invite_decline_url(
    public_app_url: str,
    *,
    notification_id: int,
) -> str:
    """URL that declines the folder invite after login."""
    query = urlencode({"invite": notification_id, "action": "decline"})
    return f"{_join(public_app_url, '')}?{query}"


def company_invite_accept_url(
    public_app_url: str,
    *,
    notification_id: int,
) -> str:
    """URL that opens company and accepts the invite after login."""
    query = urlencode({"invite": notification_id, "action": "accept"})
    return f"{_join(public_app_url, 'company')}?{query}"


def company_invite_decline_url(
    public_app_url: str,
    *,
    notification_id: int,
) -> str:
    """URL that declines the company invite after login."""
    query = urlencode({"invite": notification_id, "action": "decline"})
    return f"{_join(public_app_url, '')}?{query}"
