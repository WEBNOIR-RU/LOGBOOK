"""llm settings — DeepSeek official API for report generation."""

from logbook_common.settings import BaseServiceSettings


class Settings(BaseServiceSettings):
    """Service configuration for DeepSeek chat completions."""

    service_name: str = "llm"
    deepseek_api_key: str = ""
    deepseek_base_url: str = "https://api.deepseek.com"
    # Post-2026-07-24: only deepseek-v4-flash / deepseek-v4-pro.
    # Flash is the cheap default; client disables thinking (legacy chat mode).
    deepseek_model: str = "deepseek-v4-flash"
    temperature: float = 0.1


def get_settings() -> Settings:
    """Load settings from environment."""
    return Settings()
