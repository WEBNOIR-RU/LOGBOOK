"""Gateway health tests."""

from fastapi.testclient import TestClient

from api_gateway.main import app


def test_api_status() -> None:
    with TestClient(app) as client:
        response = client.get("/api/v1/status")
    assert response.status_code == 200
    body = response.json()
    assert body["service"] == "api-gateway"
    assert "transcription" in body["workers"]
