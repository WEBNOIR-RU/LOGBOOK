"""llm settings."""

from logbook_common.settings import BaseServiceSettings


class Settings(BaseServiceSettings):
    """Service configuration for RouterAI chat completions."""

    service_name: str = "llm"
    routerai_api_key: str = ""
    routerai_base_url: str = "https://routerai.ru/api/v1"
    routerai_llm_model: str = "openai/gpt-4o-mini"
    temperature: float = 0.1


def get_settings() -> Settings:
    """Load settings from environment."""
    return Settings()
