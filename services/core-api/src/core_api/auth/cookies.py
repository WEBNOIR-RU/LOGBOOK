"""HttpOnly refresh-token cookie helpers for browser sessions."""

from __future__ import annotations

from typing import Literal

from fastapi import Request, Response

REFRESH_COOKIE_WEB: Literal["logbook_refresh"] = "logbook_refresh"
REFRESH_COOKIE_ADMIN: Literal["logbook_admin_refresh"] = "logbook_admin_refresh"


def _is_secure(request: Request, environment: str) -> bool:
    if environment.lower() in {"production", "prod"}:
        return True
    proto = request.headers.get("x-forwarded-proto", "").lower()
    if proto == "https":
        return True
    return request.url.scheme == "https"


def set_refresh_cookie(
    response: Response,
    *,
    request: Request,
    token: str,
    max_age_seconds: int,
    environment: str,
    cookie_name: Literal["logbook_refresh", "logbook_admin_refresh"],
) -> None:
    """Attach an HttpOnly refresh cookie to ``response``."""
    response.set_cookie(
        key=cookie_name,
        value=token,
        max_age=max_age_seconds,
        httponly=True,
        secure=_is_secure(request, environment),
        samesite="lax",
        path="/",
    )


def clear_refresh_cookie(
    response: Response,
    *,
    request: Request,
    environment: str,
    cookie_name: Literal["logbook_refresh", "logbook_admin_refresh"],
) -> None:
    """Expire the refresh cookie."""
    response.delete_cookie(
        key=cookie_name,
        path="/",
        secure=_is_secure(request, environment),
        httponly=True,
        samesite="lax",
    )


def read_refresh_token(
    request: Request,
    *,
    body_token: str | None,
    cookie_name: str,
) -> str | None:
    """Prefer body token (bots/API clients), else HttpOnly cookie (browsers)."""
    if body_token and body_token.strip():
        return body_token.strip()
    cookie = request.cookies.get(cookie_name)
    if cookie and cookie.strip():
        return cookie.strip()
    return None
