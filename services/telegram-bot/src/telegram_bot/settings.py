"""telegram-bot settings — Telegram Bot API + LogBook API gateway."""

from logbook_common.settings import BaseServiceSettings
from pydantic import AliasChoices, Field, field_validator


class Settings(BaseServiceSettings):
    """Service configuration for Telegram bot worker."""

    service_name: str = "telegram-bot"

    # Telegram Bot API
    telegram_bot_token: str = Field(
        default="",
        validation_alias=AliasChoices(
            "TELEGRAM_BOT_TOKEN",
            "TELEGRAM_TOKEN",
            "telegram_bot_token",
        ),
    )
    telegram_proxy: str | None = Field(
        default=None,
        validation_alias=AliasChoices(
            "TELEGRAM_PROXY",
            "telegram_proxy",
        ),
    )
    telegram_bot_username: str = ""
    telegram_bot_internal_secret: str = ""

    # LogBook API (internal Docker network)
    api_gateway_url: str = "http://api-gateway:8000"
    public_app_url: str = "https://app.log-book.tech"

    # Polling / fallback
    polling_fallback_seconds: int = 15  # API poll when RabbitMQ event missed
    polling_interval: int = 15  # legacy compat

    @field_validator("telegram_proxy", mode="before")
    @classmethod
    def _empty_proxy_to_none(cls, value: object) -> object:
        """Treat blank TELEGRAM_PROXY as unset."""
        if value is None:
            return None
        if isinstance(value, str) and not value.strip():
            return None
        return value


def get_settings() -> Settings:
    """Load settings from environment."""
    return Settings()
