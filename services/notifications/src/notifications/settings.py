"""SMTP settings for the notifications worker."""

from functools import lru_cache

from logbook_common.settings import BaseServiceSettings


class Settings(BaseServiceSettings):
    """Service configuration including outbound email."""

    service_name: str = "notifications"

    # Public web origin for CTA links in emails (no trailing slash).
    public_app_url: str = "http://localhost:5173"

    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    # Shared SMTP; From addresses are split by purpose (auth vs notifications).
    smtp_from_auth: str = "LOGBOOK <noreply@logbook.local>"
    smtp_from_notify: str = "LOGBOOK <notify@logbook.local>"
    smtp_use_tls: bool = True
    smtp_use_ssl: bool = False

    @property
    def smtp_configured(self) -> bool:
        """Return True when SMTP host is set (email delivery enabled)."""
        return bool(self.smtp_host.strip())


@lru_cache
def get_settings() -> Settings:
    """Load and cache settings from the environment."""
    return Settings()
