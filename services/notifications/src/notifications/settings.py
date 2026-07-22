"""SMTP settings for the notifications worker."""

from functools import lru_cache

from logbook_common.settings import BaseServiceSettings


class Settings(BaseServiceSettings):
    """Service configuration including outbound email."""

    service_name: str = "notifications"

    # Public web origin for CTA links in emails (no trailing slash).
    public_app_url: str = "http://localhost:5173"

    # Shared SMTP server (typical: port 465 + SSL, or 587 + STARTTLS).
    smtp_host: str = ""
    smtp_port: int = 465
    smtp_use_tls: bool = False
    smtp_use_ssl: bool = True

    # Registration / email-change OTP mailbox
    mail_login_auth: str = ""
    mail_password_auth: str = ""

    # Invites / product notifications mailbox
    mail_login_notify: str = ""
    mail_password_notify: str = ""

    @property
    def smtp_configured(self) -> bool:
        """Return True when SMTP host is set (email delivery enabled)."""
        return bool(self.smtp_host.strip())

    @staticmethod
    def from_header(login: str) -> str:
        """Build a From header from a mailbox login."""
        addr = login.strip()
        if not addr:
            return "LOGBOOK <noreply@logbook.local>"
        if "<" in addr:
            return addr
        return f"LOGBOOK <{addr}>"


@lru_cache
def get_settings() -> Settings:
    """Load and cache settings from the environment."""
    return Settings()
