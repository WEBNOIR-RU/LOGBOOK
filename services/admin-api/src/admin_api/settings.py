"""Admin API settings."""

from functools import lru_cache
from typing import Self

from logbook_common.settings import BaseServiceSettings
from pydantic import Field, model_validator

DEFAULT_ADMIN_JWT_SECRET = "change-me-admin-jwt-in-production"


class Settings(BaseServiceSettings):
    """admin-api environment configuration."""

    service_name: str = "admin-api"
    database_url: str = (
        "postgresql+asyncpg://tovarishch:tovarishch@postgres:5432/tovarishch"
    )
    admin_jwt_secret: str = DEFAULT_ADMIN_JWT_SECRET
    jwt_access_ttl_minutes: int = 30
    jwt_refresh_ttl_days: int = 7
    jwt_algorithm: str = "HS256"
    admin_emails: str = Field(
        default="",
        description="Comma-separated emails promoted/created as platform admin",
    )
    admin_password: str = Field(
        default="",
        description="Password set for ADMIN_EMAILS on bootstrap (create or reset)",
    )
    rabbitmq_user: str = "logbook"
    rabbitmq_password: str = "logbook"
    rabbitmq_management_url: str = "http://rabbitmq:15672"
    redis_url: str = "redis://redis:6379/0"
    sql_statement_timeout_ms: int = 15_000
    sql_max_rows: int = 1000
    backup_dir: str = Field(
        default="/data/backups",
        description="Directory for DB/media backup files and logs",
    )
    media_root: str = Field(
        default="/data/media",
        description="Media volume path (optional include in backups)",
    )
    # Comma-separated browser origins for CORS (never "*")
    cors_origins: str = (
        "http://localhost:5174,http://127.0.0.1:5174,"
        "http://localhost:8089,http://127.0.0.1:8089"
    )
    auth_login_rate_limit: int = 10
    auth_login_rate_window_seconds: int = 300
    announcement_send_rate_limit: int = 5
    announcement_send_rate_window_seconds: int = 3600

    @property
    def admin_email_list(self) -> list[str]:
        """Parse ADMIN_EMAILS into a normalized list."""
        if not self.admin_emails.strip():
            return []
        return [e.strip().lower() for e in self.admin_emails.split(",") if e.strip()]

    @model_validator(mode="after")
    def _reject_default_jwt_secret_in_production(self) -> Self:
        env = self.environment.lower()
        if (
            env in {"production", "prod"}
            and self.admin_jwt_secret == DEFAULT_ADMIN_JWT_SECRET
        ):
            msg = "ADMIN_JWT_SECRET must be set to a strong value in production"
            raise ValueError(msg)
        if (
            env in {"production", "prod"}
            and self.admin_password.strip()
            and len(self.admin_password) < 10
        ):
            msg = "ADMIN_PASSWORD must be at least 10 characters in production"
            raise ValueError(msg)
        return self


@lru_cache
def get_settings() -> Settings:
    """Load and cache settings from the environment."""
    return Settings()
