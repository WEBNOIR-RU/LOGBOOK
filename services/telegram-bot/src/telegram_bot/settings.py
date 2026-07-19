"""telegram-bot settings."""

from logbook_common.settings import BaseServiceSettings


class Settings(BaseServiceSettings):
    """Service configuration."""

    service_name: str = "telegram-bot"


def get_settings() -> Settings:
    """Load settings from environment."""
    return Settings()
