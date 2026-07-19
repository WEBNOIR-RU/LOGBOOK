"""Health tests."""

from fastapi.testclient import TestClient

from telegram_bot.main import app


def test_health() -> None:
    with TestClient(app) as client:
        response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["service"] == "telegram-bot"
