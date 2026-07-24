"""API Gateway settings."""

from logbook_common.settings import BaseServiceSettings


class Settings(BaseServiceSettings):
    """Gateway-specific configuration."""

    service_name: str = "api-gateway"
    core_api_url: str = "http://core-api:8000"
    # Comma-separated browser origins (never "*")
    cors_origins: str = (
        "http://localhost:5173,http://127.0.0.1:5173,"
        "http://localhost:8080,http://127.0.0.1:8080"
    )


def get_settings() -> Settings:
    """Load settings from environment."""
    return Settings()
