"""SQL statement guard: allow DML only, single statement, no DDL."""

from __future__ import annotations

import re

_FORBIDDEN = re.compile(
    r"\b("
    r"drop|alter|create|truncate|grant|revoke|copy|call|do|"
    r"comment|vacuum|analyze|reindex|cluster|discard|"
    r"security\s+label|listen|notify|unlisten|load|"
    r"set\s+role|reset\s+role|set\s+session\s+authorization|"
    r"prepare|deallocate|execute|lock|checkpoint|"
    r"pg_sleep|lo_import|lo_export"
    r")\b",
    re.IGNORECASE,
)

_ALLOWED_START = re.compile(
    r"^\s*(with\b|select\b|insert\b|update\b|delete\b)",
    re.IGNORECASE,
)


class SqlGuardError(ValueError):
    """Raised when SQL is rejected by the admin guard."""


def normalize_sql(sql: str) -> str:
    """Strip comments and trailing semicolons for classification."""
    # Remove block comments
    cleaned = re.sub(r"/\*.*?\*/", " ", sql, flags=re.DOTALL)
    # Remove line comments
    cleaned = re.sub(r"--.*?$", " ", cleaned, flags=re.MULTILINE)
    return cleaned.strip()


def classify_statement(sql: str) -> str:
    """Return statement type: select|insert|update|delete|with."""
    cleaned = normalize_sql(sql)
    if not cleaned:
        raise SqlGuardError("Пустой SQL")
    # Disallow multiple statements
    body = cleaned.rstrip(";").strip()
    if ";" in body:
        raise SqlGuardError("Разрешён только один SQL-запрос")
    if _FORBIDDEN.search(body):
        raise SqlGuardError("Запрещённая операция (DDL и служебные команды недоступны)")
    if not _ALLOWED_START.match(body):
        raise SqlGuardError("Разрешены только SELECT, INSERT, UPDATE, DELETE")
    first = body.split(None, 1)[0].lower()
    if first == "with":
        # CTE — treat as select unless clearly mutating (best-effort)
        if re.search(r"\b(insert|update|delete)\b", body, re.IGNORECASE):
            return "dml"
        return "select"
    return first


def assert_safe_sql(sql: str) -> str:
    """Validate SQL and return statement type."""
    return classify_statement(sql)
