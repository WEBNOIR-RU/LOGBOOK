"""Tests for shared settings."""

from logbook_common.settings import BaseServiceSettings


def test_default_settings() -> None:
    settings = BaseServiceSettings()
    assert settings.port == 8000
    assert settings.redis_url.startswith("redis://")
