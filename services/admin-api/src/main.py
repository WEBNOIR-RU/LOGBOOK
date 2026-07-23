"""Uvicorn entrypoint — ``uvicorn main:app --app-dir src``."""

from admin_api.main import app

__all__ = ["app"]
