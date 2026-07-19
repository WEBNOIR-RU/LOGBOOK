"""Uvicorn entrypoint: `uvicorn main:app --app-dir src`."""

from api_gateway.main import app

__all__ = ["app"]
