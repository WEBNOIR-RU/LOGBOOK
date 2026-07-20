"""Uvicorn entrypoint: `uvicorn main:app --app-dir src`."""

from core_api.main import app

__all__ = ["app"]
