"""CORS origin parsing shared by gateway and APIs."""

from __future__ import annotations


def parse_cors_origins(raw: str) -> list[str]:
    """Parse a comma-separated CORS origin list.

    Empty input yields an empty list (callers should apply safe defaults).
    The wildcard ``*`` is rejected when credentials are required — callers must
    never combine ``*`` with ``allow_credentials=True``.
    """
    origins = [part.strip() for part in raw.split(",") if part.strip()]
    if "*" in origins:
        msg = (
            "CORS_ORIGINS must not include '*' when cookies/credentials are used; "
            "list explicit origins instead"
        )
        raise ValueError(msg)
    return origins


def resolve_cors_origins(raw: str, *, defaults: list[str]) -> list[str]:
    """Return configured origins or ``defaults`` when unset."""
    parsed = parse_cors_origins(raw) if raw.strip() else []
    return parsed or list(defaults)
