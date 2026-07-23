"""SQL console routes."""

from __future__ import annotations

from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from admin_api.audit import write_audit
from admin_api.db import get_db
from admin_api.deps import get_current_admin
from admin_api.models import User
from admin_api.schemas import SqlExecuteRequest, SqlExecuteResponse
from admin_api.settings import Settings, get_settings
from admin_api.sql_guard import SqlGuardError, assert_safe_sql, normalize_sql

router = APIRouter(prefix="/sql", tags=["sql"])


@router.post("/execute", response_model=SqlExecuteResponse)
async def execute_sql(
    body: SqlExecuteRequest,
    request: Request,
    db: Annotated[AsyncSession, Depends(get_db)],
    admin: Annotated[User, Depends(get_current_admin)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> SqlExecuteResponse:
    """Execute a single DML/SELECT statement with audit logging."""
    admin_id = admin.id
    ip = request.client.host if request.client else None
    try:
        stmt_type = assert_safe_sql(body.sql)
    except SqlGuardError as exc:
        await write_audit(
            db,
            user_id=admin_id,
            action="sql.execute",
            sql_text=body.sql,
            ip_address=ip,
            error=str(exc),
        )
        await db.commit()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)
        ) from exc

    cleaned = normalize_sql(body.sql).rstrip(";").strip()
    columns: list[str] = []
    rows: list[dict[str, Any]] = []
    rows_affected: int | None = None
    truncated = False

    try:
        await db.execute(
            text(
                f"SET LOCAL statement_timeout = '{settings.sql_statement_timeout_ms}'"
            ),
        )
        result = await db.execute(text(cleaned))
        # CursorResult exposes returns_rows / rowcount at runtime.
        returns_rows = bool(getattr(result, "returns_rows", False))
        rowcount = getattr(result, "rowcount", None)

        if returns_rows:
            mappings = result.mappings().all()
            columns = list(result.keys())
            limit = settings.sql_max_rows
            if len(mappings) > limit:
                mappings = mappings[:limit]
                truncated = True
            for mapping in mappings:
                item: dict[str, Any] = {}
                for k, v in mapping.items():
                    item[k] = v.isoformat() if hasattr(v, "isoformat") else v
                rows.append(item)
            rows_affected = len(rows)
        else:
            rows_affected = int(rowcount) if rowcount is not None else 0

        await write_audit(
            db,
            user_id=admin_id,
            action="sql.execute",
            sql_text=cleaned,
            rows_affected=rows_affected,
            ip_address=ip,
        )
        await db.commit()
    except Exception as exc:  # noqa: BLE001
        await db.rollback()
        await write_audit(
            db,
            user_id=admin_id,
            action="sql.execute",
            sql_text=cleaned,
            ip_address=ip,
            error=str(exc),
        )
        await db.commit()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc

    return SqlExecuteResponse(
        columns=columns,
        rows=rows,
        rows_affected=rows_affected,
        truncated=truncated,
        statement_type=stmt_type,
    )
