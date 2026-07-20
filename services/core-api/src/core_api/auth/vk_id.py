"""VK ID OAuth 2.1 + PKCE helpers and HTTP client."""

from __future__ import annotations

import base64
import hashlib
import secrets
import string
from dataclasses import dataclass
from typing import Any
from urllib.parse import urlencode

import httpx

from core_api.settings import Settings

VK_AUTHORIZE_URL = "https://id.vk.ru/authorize"
VK_TOKEN_URL = "https://id.vk.ru/oauth2/auth"
VK_USER_INFO_URL = "https://id.vk.ru/oauth2/user_info"

PROVIDER_VK = "vk"
OAUTH_STATE_TTL_SECONDS = 600
OAUTH_TICKET_TTL_SECONDS = 120

_PKCE_ALPHABET = string.ascii_letters + string.digits + "-_"


@dataclass(frozen=True, slots=True)
class VkUserInfo:
    """Normalized VK ID user profile."""

    provider_user_id: str
    email: str | None
    first_name: str | None
    last_name: str | None
    avatar: str | None


class VkIdError(Exception):
    """Raised when VK ID HTTP or payload handling fails."""

    def __init__(self, message: str, *, status_code: int | None = None) -> None:
        super().__init__(message)
        self.status_code = status_code


def generate_code_verifier(length: int = 64) -> str:
    """Generate a PKCE code_verifier (43–128 chars, unreserved alphabet)."""
    if length < 43 or length > 128:
        raise ValueError("code_verifier length must be between 43 and 128")
    return "".join(secrets.choice(_PKCE_ALPHABET) for _ in range(length))


def code_challenge_s256(code_verifier: str) -> str:
    """Return BASE64URL-ENCODE(SHA256(ASCII(code_verifier))) without padding."""
    digest = hashlib.sha256(code_verifier.encode("ascii")).digest()
    return base64.urlsafe_b64encode(digest).decode("ascii").rstrip("=")


def generate_oauth_state(length: int = 48) -> str:
    """Generate an opaque OAuth ``state`` value (≥32 chars)."""
    if length < 32:
        raise ValueError("state length must be at least 32")
    return secrets.token_urlsafe(length)[:length]


def generate_login_ticket() -> str:
    """Generate a one-time login ticket token."""
    return secrets.token_urlsafe(32)


def build_authorize_url(
    *,
    settings: Settings,
    state: str,
    code_verifier: str,
) -> str:
    """Build the VK ID authorize URL with PKCE S256."""
    if not settings.vk_client_id:
        raise VkIdError("VK ID is not configured")
    params = {
        "response_type": "code",
        "client_id": settings.vk_client_id,
        "redirect_uri": settings.vk_redirect_uri,
        "state": state,
        "code_challenge": code_challenge_s256(code_verifier),
        "code_challenge_method": "S256",
        "scope": settings.vk_scope,
    }
    return f"{VK_AUTHORIZE_URL}?{urlencode(params)}"


async def exchange_authorization_code(
    *,
    settings: Settings,
    code: str,
    code_verifier: str,
    device_id: str,
    client: httpx.AsyncClient | None = None,
) -> dict[str, Any]:
    """Exchange an authorization code for VK tokens.

    Args:
        settings: App settings with VK client credentials.
        code: Authorization code from the callback.
        code_verifier: PKCE verifier stored with the OAuth state.
        device_id: Device id returned by VK on redirect.
        client: Optional shared httpx client.

    Returns:
        Parsed JSON token payload from VK ID.

    Raises:
        VkIdError: On HTTP or payload failure.
    """
    if not settings.vk_client_id:
        raise VkIdError("VK ID is not configured")

    data: dict[str, str] = {
        "grant_type": "authorization_code",
        "code": code,
        "code_verifier": code_verifier,
        "client_id": settings.vk_client_id,
        "device_id": device_id,
        "redirect_uri": settings.vk_redirect_uri,
    }
    if settings.vk_client_secret:
        data["client_secret"] = settings.vk_client_secret
        data["service_token"] = settings.vk_client_secret

    owns_client = client is None
    http = client or httpx.AsyncClient(timeout=httpx.Timeout(30.0))
    try:
        response = await http.post(
            VK_TOKEN_URL,
            data=data,
            headers={"Content-Type": "application/x-www-form-urlencoded"},
        )
    finally:
        if owns_client:
            await http.aclose()

    if response.status_code >= 400:
        raise VkIdError(
            f"VK token exchange failed ({response.status_code})",
            status_code=response.status_code,
        )
    payload = response.json()
    if not isinstance(payload, dict) or not payload.get("access_token"):
        raise VkIdError("VK token response missing access_token")
    return payload


async def fetch_user_info(
    *,
    settings: Settings,
    access_token: str,
    client: httpx.AsyncClient | None = None,
) -> VkUserInfo:
    """Fetch VK ID user profile for an access token.

    Args:
        settings: App settings with VK client id.
        access_token: Short-lived VK access token.
        client: Optional shared httpx client.

    Returns:
        Normalized ``VkUserInfo``.

    Raises:
        VkIdError: On HTTP or payload failure.
    """
    if not settings.vk_client_id:
        raise VkIdError("VK ID is not configured")

    data = {
        "client_id": settings.vk_client_id,
        "access_token": access_token,
    }
    owns_client = client is None
    http = client or httpx.AsyncClient(timeout=httpx.Timeout(30.0))
    try:
        response = await http.post(
            VK_USER_INFO_URL,
            data=data,
            headers={"Content-Type": "application/x-www-form-urlencoded"},
        )
    finally:
        if owns_client:
            await http.aclose()

    if response.status_code >= 400:
        raise VkIdError(
            f"VK user_info failed ({response.status_code})",
            status_code=response.status_code,
        )
    payload = response.json()
    if not isinstance(payload, dict):
        raise VkIdError("VK user_info response is not an object")
    user = payload.get("user")
    if not isinstance(user, dict):
        raise VkIdError("VK user_info missing user object")

    raw_id = user.get("user_id")
    if raw_id is None:
        raise VkIdError("VK user_info missing user_id")
    provider_user_id = str(raw_id).strip()
    if not provider_user_id:
        raise VkIdError("VK user_info empty user_id")

    email_raw = user.get("email")
    email = (
        str(email_raw).strip().lower()
        if isinstance(email_raw, str) and email_raw.strip()
        else None
    )
    first = user.get("first_name")
    last = user.get("last_name")
    avatar = user.get("avatar")
    first_name = (
        str(first).strip() if isinstance(first, str) and first.strip() else None
    )
    last_name = str(last).strip() if isinstance(last, str) and last.strip() else None
    avatar_url = (
        str(avatar).strip() if isinstance(avatar, str) and avatar.strip() else None
    )
    return VkUserInfo(
        provider_user_id=provider_user_id,
        email=email,
        first_name=first_name,
        last_name=last_name,
        avatar=avatar_url,
    )


def placeholder_email(provider_user_id: str) -> str:
    """Build a local placeholder email when VK did not return one."""
    return f"vk_{provider_user_id}@users.logbook.local"
