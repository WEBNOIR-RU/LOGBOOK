"""HttpOnly refresh-token cookie helpers for the admin panel."""

from __future__ import annotations

from fastapi import Request, Response

# Keep name aligned with core_api.auth.cookies.REFRESH_COOKIE_ADMIN
REFRESH_COOKIE_ADMIN = "logbook_admin_refresh"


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
) -> None:
    """Attach an HttpOnly admin refresh cookie."""
    response.set_cookie(
        key=REFRESH_COOKIE_ADMIN,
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
) -> None:
    """Expire the admin refresh cookie."""
    response.delete_cookie(
        key=REFRESH_COOKIE_ADMIN,
        path="/",
        secure=_is_secure(request, environment),
        httponly=True,
        samesite="lax",
    )


def read_refresh_token(request: Request, *, body_token: str | None) -> str | None:
    """Prefer body token, else admin HttpOnly cookie."""
    if body_token and body_token.strip():
        return body_token.strip()
    cookie = request.cookies.get(REFRESH_COOKIE_ADMIN)
    if cookie and cookie.strip():
        return cookie.strip()
    return None
