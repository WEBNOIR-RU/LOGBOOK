"""transcription settings."""

from logbook_common.settings import BaseServiceSettings


class Settings(BaseServiceSettings):
    """Service configuration for RouterAI ASR."""

    service_name: str = "transcription"
    routerai_api_key: str = ""
    routerai_base_url: str = "https://routerai.ru/api/v1"
    routerai_model: str = "openai/whisper-large-v3-turbo"
    temperature: float = 0.1
    media_root: str = "/data/media"


def get_settings() -> Settings:
    """Load settings from environment."""
    return Settings()
