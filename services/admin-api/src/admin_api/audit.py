"""Helpers to write admin audit log rows."""

from __future__ import annotations

from datetime import UTC, datetime

from sqlalchemy.ext.asyncio import AsyncSession

from admin_api.models import AdminAuditLog


async def write_audit(
    db: AsyncSession,
    *,
    user_id: int,
    action: str,
    sql_text: str | None = None,
    params: str | None = None,
    rows_affected: int | None = None,
    ip_address: str | None = None,
    error: str | None = None,
) -> None:
    """Persist an audit log entry (caller commits)."""
    db.add(
        AdminAuditLog(
            user_id=user_id,
            action=action,
            sql_text=sql_text,
            params=params,
            rows_affected=rows_affected,
            ip_address=ip_address,
            error=error,
            created_at=datetime.now(UTC),
        ),
    )
