"""API Gateway settings."""

from logbook_common.settings import BaseServiceSettings


class Settings(BaseServiceSettings):
    """Gateway-specific configuration."""

    service_name: str = "api-gateway"


def get_settings() -> Settings:
    """Load settings from environment."""
    return Settings()
