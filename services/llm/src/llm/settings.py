"""llm settings — DeepSeek official API for report generation."""

from logbook_common.settings import BaseServiceSettings


class Settings(BaseServiceSettings):
    """Service configuration for DeepSeek chat completions."""

    service_name: str = "llm"
    deepseek_api_key: str = ""
    deepseek_base_url: str = "https://api.deepseek.com"
    deepseek_model: str = "deepseek-chat"
    temperature: float = 0.1


def get_settings() -> Settings:
    """Load settings from environment."""
    return Settings()
