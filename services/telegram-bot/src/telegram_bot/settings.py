"""telegram-bot settings — Telegram Bot API + LogBook API gateway."""

from logbook_common.settings import BaseServiceSettings


class Settings(BaseServiceSettings):
    """Service configuration for Telegram bot worker."""

    service_name: str = "telegram-bot"

    # Telegram Bot API
    telegram_bot_token: str = ""
    telegram_proxy: str | None = None
    telegram_bot_username: str = ""
    telegram_bot_internal_secret: str = ""

    # LogBook API (internal Docker network)
    api_gateway_url: str = "http://api-gateway:8000"
    public_app_url: str = "https://app.log-book.tech"

    # Polling / fallback
    polling_fallback_seconds: int = 300  # fallback every 5 min
    polling_interval: int = 15  # legacy compat


def get_settings() -> Settings:
    """Load settings from environment."""
    return Settings()
