"""Admin audit log listing."""

from __future__ import annotations

from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from admin_api.db import get_db
from admin_api.deps import get_current_admin
from admin_api.models import AdminAuditLog, User
from admin_api.schemas import AuditLogItem, AuditLogResponse

router = APIRouter(prefix="/audit", tags=["audit"])


@router.get("", response_model=AuditLogResponse)
async def list_audit(
    db: Annotated[AsyncSession, Depends(get_db)],
    _admin: Annotated[User, Depends(get_current_admin)],
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 50,
    action: Annotated[str | None, Query(max_length=64)] = None,
    user_id: Annotated[int | None, Query()] = None,
) -> AuditLogResponse:
    """List platform admin audit events."""
    filters: list[Any] = []
    if action:
        filters.append(AdminAuditLog.action == action)
    if user_id is not None:
        filters.append(AdminAuditLog.user_id == user_id)

    count_stmt = select(func.count()).select_from(AdminAuditLog)
    if filters:
        count_stmt = count_stmt.where(*filters)
    total = int((await db.execute(count_stmt)).scalar_one())

    stmt = (
        select(AdminAuditLog, User.email)
        .outerjoin(User, User.id == AdminAuditLog.user_id)
        .order_by(AdminAuditLog.id.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    )
    if filters:
        stmt = stmt.where(*filters)

    rows = (await db.execute(stmt)).all()
    items = [
        AuditLogItem(
            id=log.id,
            user_id=log.user_id,
            user_email=email,
            action=log.action,
            sql_text=log.sql_text,
            params=log.params,
            rows_affected=log.rows_affected,
            ip_address=log.ip_address,
            error=log.error,
            created_at=log.created_at,
        )
        for log, email in rows
    ]
    return AuditLogResponse(items=items, total=total, page=page, page_size=page_size)
