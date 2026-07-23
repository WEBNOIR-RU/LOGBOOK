"""SQL guard unit tests."""

from __future__ import annotations

import pytest

from admin_api.sql_guard import SqlGuardError, assert_safe_sql


def test_allows_select() -> None:
    assert assert_safe_sql("SELECT 1") == "select"


def test_allows_insert_update_delete() -> None:
    assert assert_safe_sql("INSERT INTO users (email) VALUES ('a')") == "insert"
    assert assert_safe_sql("UPDATE users SET is_active = true WHERE id = 1") == "update"
    assert assert_safe_sql("DELETE FROM users WHERE id = 1") == "delete"


def test_rejects_ddl() -> None:
    with pytest.raises(SqlGuardError):
        assert_safe_sql("DROP TABLE users")
    with pytest.raises(SqlGuardError):
        assert_safe_sql("ALTER TABLE users ADD COLUMN x int")
    with pytest.raises(SqlGuardError):
        assert_safe_sql("TRUNCATE users")


def test_rejects_multiple_statements() -> None:
    with pytest.raises(SqlGuardError):
        assert_safe_sql("SELECT 1; SELECT 2")
