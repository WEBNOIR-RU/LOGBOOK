"""Core API settings."""

from functools import lru_cache

from logbook_common.settings import BaseServiceSettings


class Settings(BaseServiceSettings):
    """core-api environment configuration."""

    service_name: str = "core-api"
    database_url: str = (
        "postgresql+asyncpg://tovarishch:tovarishch@postgres:5432/tovarishch"
    )
    jwt_secret: str = "change-me-in-production-use-long-random-string"
    jwt_access_ttl_minutes: int = 30
    jwt_refresh_ttl_days: int = 14
    jwt_algorithm: str = "HS256"


@lru_cache
def get_settings() -> Settings:
    """Load and cache settings from the environment."""
    return Settings()
