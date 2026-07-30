"""Core API settings."""

from functools import lru_cache
from typing import Self

from logbook_common.settings import BaseServiceSettings
from pydantic import model_validator

DEFAULT_JWT_SECRET = "change-me-in-production-use-long-random-string"


class Settings(BaseServiceSettings):
    """core-api environment configuration."""

    service_name: str = "core-api"
    database_url: str = (
        "postgresql+asyncpg://tovarishch:tovarishch@postgres:5432/tovarishch"
    )
    jwt_secret: str = DEFAULT_JWT_SECRET
    jwt_access_ttl_minutes: int = 30
    jwt_refresh_ttl_days: int = 14
    jwt_algorithm: str = "HS256"
    media_root: str = "/data/media"
    outbox_poll_seconds: float = 1.0
    # Comma-separated browser origins for CORS (never "*")
    cors_origins: str = (
        "http://localhost:5173,http://127.0.0.1:5173,"
        "http://localhost:8080,http://127.0.0.1:8080"
    )
    # Auth brute-force limits (per IP / per email)
    auth_login_rate_limit: int = 20
    auth_login_rate_window_seconds: int = 300
    # Interactive chat spend controls
    chat_rate_limit_per_user: int = 30
    chat_rate_window_seconds: int = 60
    chat_daily_limit_per_user: int = 200
    # Document rename / move
    document_patch_rate_limit: int = 20
    document_patch_rate_window_seconds: int = 60
    # Avatar upload (CPU-heavy Pillow encode)
    avatar_upload_rate_limit: int = 20
    avatar_upload_rate_window_seconds: int = 3600
    # Announcement broadcast worker
    broadcast_poll_seconds: float = 2.0
    broadcast_batch_size: int = 100

    # VK ID (OAuth 2.1 + PKCE)
    vk_client_id: str = ""
    vk_client_secret: str = ""
    vk_redirect_uri: str = "http://localhost:8080/api/v1/auth/vk/callback"
    vk_frontend_complete_url: str = "http://localhost:5173/auth/vk/complete"
    vk_scope: str = "email vkid.personal_info"

    # Telegram bot account linking (deep-link bind, not OAuth login)
    telegram_bot_username: str = ""
    telegram_bot_internal_secret: str = ""
    telegram_link_ttl_seconds: int = 600

    # Web Push (PWA) — generate with: npx web-push generate-vapid-keys
    vapid_public_key: str = ""
    vapid_private_key: str = ""
    vapid_claims_email: str = "mailto:notify@log-book.tech"

    # Interactive chat → llm worker HTTP
    llm_service_url: str = "http://llm:8000"

    @model_validator(mode="after")
    def _reject_default_jwt_secret_in_production(self) -> Self:
        env = self.environment.lower()
        if env in {"production", "prod"} and self.jwt_secret == DEFAULT_JWT_SECRET:
            msg = "JWT_SECRET must be set to a strong value in production"
            raise ValueError(msg)
        return self


@lru_cache
def get_settings() -> Settings:
    """Load and cache settings from the environment."""
    return Settings()
