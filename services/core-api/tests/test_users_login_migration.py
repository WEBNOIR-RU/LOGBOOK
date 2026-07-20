"""Metadata tests for users.login Alembic migrations (no live DB)."""

from __future__ import annotations

import importlib.util
from pathlib import Path

VERSIONS = Path(__file__).resolve().parents[1] / "alembic" / "versions"
MIGRATION_0015 = VERSIONS / "20260720_0015_users_login.py"
MIGRATION_0016 = VERSIONS / "20260720_0016_users_login_random.py"


def _load_migration_module(path: Path, name: str) -> object:
    spec = importlib.util.spec_from_file_location(name, path)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def test_migration_0015_revision_chain() -> None:
    module = _load_migration_module(MIGRATION_0015, "users_login_migration_0015")
    assert module.revision == "20260720_0015"  # type: ignore[attr-defined]
    assert module.down_revision == "20260525_0014"  # type: ignore[attr-defined]


def test_migration_0015_adds_column_and_unique() -> None:
    source = MIGRATION_0015.read_text(encoding="utf-8")
    assert "users_login_key" in source
    assert "add_column" in source


def test_migration_0016_revision_chain() -> None:
    module = _load_migration_module(MIGRATION_0016, "users_login_migration_0016")
    assert module.revision == "20260720_0016"  # type: ignore[attr-defined]
    assert module.down_revision == "20260720_0015"  # type: ignore[attr-defined]


def test_migration_0016_backfill_is_random_lb_prefix() -> None:
    source = MIGRATION_0016.read_text(encoding="utf-8")
    assert "'LB_'" in source
    assert "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789" in source
    assert "generate_series(1, 8)" in source
    assert "u.id" in source
    assert "hashtext(" in source
