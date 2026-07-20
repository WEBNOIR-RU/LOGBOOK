"""Smoke helpers and model import sanity."""

from core_api import models


def test_models_exported() -> None:
    expected = {
        "User",
        "Document",
        "Workspace",
        "Folder",
        "Transcription",
        "Report",
        "Plan",
        "Role",
    }
    for name in expected:
        assert hasattr(models, name)
