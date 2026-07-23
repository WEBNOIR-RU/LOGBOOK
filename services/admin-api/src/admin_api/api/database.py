"""Database schema and table browser routes."""

from __future__ import annotations

import json
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from admin_api.audit import write_audit
from admin_api.db import get_db
from admin_api.deps import get_current_admin
from admin_api.models import User
from admin_api.schemas import (
    RowDeleteRequest,
    RowMutationRequest,
    SchemaColumn,
    SchemaForeignKey,
    SchemaGraphResponse,
    SchemaTable,
    TableRowsResponse,
)

router = APIRouter(prefix="/db", tags=["database"])

_IDENT = frozenset("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_")


def _quote_ident(name: str) -> str:
    if not name or any(c not in _IDENT for c in name):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Недопустимое имя: {name}",
        )
    return f'"{name}"'


async def _assert_table_exists(db: AsyncSession, table: str) -> None:
    result = await db.execute(
        text(
            """
            SELECT 1 FROM information_schema.tables
            WHERE table_schema = 'public'
              AND table_name = :t
              AND table_type = 'BASE TABLE'
            """,
        ),
        {"t": table},
    )
    if result.scalar_one_or_none() is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Таблица не найдена"
        )


async def _primary_key_columns(db: AsyncSession, table: str) -> list[str]:
    rows = (
        await db.execute(
            text(
                """
                SELECT kcu.column_name
                FROM information_schema.table_constraints tc
                JOIN information_schema.key_column_usage kcu
                  ON tc.constraint_name = kcu.constraint_name
                 AND tc.table_schema = kcu.table_schema
                WHERE tc.table_schema = 'public'
                  AND tc.table_name = :t
                  AND tc.constraint_type = 'PRIMARY KEY'
                ORDER BY kcu.ordinal_position
                """,
            ),
            {"t": table},
        )
    ).all()
    return [str(r[0]) for r in rows]


@router.get("/schema", response_model=SchemaGraphResponse)
async def get_schema(
    db: Annotated[AsyncSession, Depends(get_db)],
    _admin: Annotated[User, Depends(get_current_admin)],
) -> SchemaGraphResponse:
    """Return public schema tables, columns, and foreign keys."""
    tables_rows = (
        await db.execute(
            text(
                """
                SELECT table_name
                FROM information_schema.tables
                WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
                ORDER BY table_name
                """,
            ),
        )
    ).all()
    table_names = [str(r[0]) for r in tables_rows]

    cols_rows = (
        await db.execute(
            text(
                """
                SELECT
                    c.table_name,
                    c.column_name,
                    c.data_type,
                    c.is_nullable,
                    c.column_default,
                    CASE
                        WHEN pk.column_name IS NOT NULL THEN true
                        ELSE false
                    END AS is_pk
                FROM information_schema.columns c
                LEFT JOIN (
                    SELECT kcu.table_name, kcu.column_name
                    FROM information_schema.table_constraints tc
                    JOIN information_schema.key_column_usage kcu
                      ON tc.constraint_name = kcu.constraint_name
                     AND tc.table_schema = kcu.table_schema
                    WHERE tc.table_schema = 'public'
                      AND tc.constraint_type = 'PRIMARY KEY'
                ) pk
                  ON pk.table_name = c.table_name
                 AND pk.column_name = c.column_name
                WHERE c.table_schema = 'public'
                ORDER BY c.table_name, c.ordinal_position
                """,
            ),
        )
    ).all()

    by_table: dict[str, list[SchemaColumn]] = {t: [] for t in table_names}
    for row in cols_rows:
        tname = str(row[0])
        if tname not in by_table:
            continue
        by_table[tname].append(
            SchemaColumn(
                name=str(row[1]),
                data_type=str(row[2]),
                is_nullable=str(row[3]).upper() == "YES",
                is_primary_key=bool(row[5]),
                default=str(row[4]) if row[4] is not None else None,
            ),
        )

    fk_rows = (
        await db.execute(
            text(
                """
                SELECT
                    tc.constraint_name,
                    kcu.table_name AS from_table,
                    kcu.column_name AS from_column,
                    ccu.table_name AS to_table,
                    ccu.column_name AS to_column
                FROM information_schema.table_constraints tc
                JOIN information_schema.key_column_usage kcu
                  ON tc.constraint_name = kcu.constraint_name
                 AND tc.table_schema = kcu.table_schema
                JOIN information_schema.constraint_column_usage ccu
                  ON ccu.constraint_name = tc.constraint_name
                 AND ccu.table_schema = tc.table_schema
                WHERE tc.table_schema = 'public' AND tc.constraint_type = 'FOREIGN KEY'
                ORDER BY tc.constraint_name
                """,
            ),
        )
    ).all()

    return SchemaGraphResponse(
        tables=[SchemaTable(name=n, columns=by_table.get(n, [])) for n in table_names],
        foreign_keys=[
            SchemaForeignKey(
                constraint_name=str(r[0]),
                from_table=str(r[1]),
                from_column=str(r[2]),
                to_table=str(r[3]),
                to_column=str(r[4]),
            )
            for r in fk_rows
        ],
    )


@router.get("/tables/{table}/rows", response_model=TableRowsResponse)
async def table_rows(
    table: str,
    db: Annotated[AsyncSession, Depends(get_db)],
    _admin: Annotated[User, Depends(get_current_admin)],
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 25,
) -> TableRowsResponse:
    """Preview rows from a public table."""
    await _assert_table_exists(db, table)
    qtable = _quote_ident(table)
    total = int(
        (await db.execute(text(f"SELECT COUNT(*) FROM {qtable}"))).scalar_one(),  # noqa: S608
    )
    pk = await _primary_key_columns(db, table)
    order = ", ".join(_quote_ident(c) for c in pk) if pk else "1"
    offset = (page - 1) * page_size
    result = await db.execute(
        text(f"SELECT * FROM {qtable} ORDER BY {order} OFFSET :off LIMIT :lim"),  # noqa: S608
        {"off": offset, "lim": page_size},
    )
    rows_raw = result.mappings().all()
    columns = list(result.keys())
    rows: list[dict[str, Any]] = []
    for mapping in rows_raw:
        item: dict[str, Any] = {}
        for k, v in mapping.items():
            if hasattr(v, "isoformat"):
                item[k] = v.isoformat()
            else:
                item[k] = v
        rows.append(item)
    return TableRowsResponse(
        table=table,
        columns=columns,
        rows=rows,
        total=total,
        page=page,
        page_size=page_size,
        primary_key=pk,
    )


@router.post("/tables/{table}/rows", status_code=status.HTTP_201_CREATED)
async def insert_row(
    table: str,
    body: RowMutationRequest,
    request: Request,
    db: Annotated[AsyncSession, Depends(get_db)],
    admin: Annotated[User, Depends(get_current_admin)],
) -> dict[str, Any]:
    """Insert a row into a public table."""
    admin_id = admin.id
    await _assert_table_exists(db, table)
    if not body.values:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="Пустые values"
        )
    cols = list(body.values.keys())
    for c in cols:
        _quote_ident(c)
    qtable = _quote_ident(table)
    col_sql = ", ".join(_quote_ident(c) for c in cols)
    placeholders = ", ".join(f":v{i}" for i in range(len(cols)))
    params = {f"v{i}": body.values[c] for i, c in enumerate(cols)}
    sql = f"INSERT INTO {qtable} ({col_sql}) VALUES ({placeholders}) RETURNING *"  # noqa: S608
    try:
        result = await db.execute(text(sql), params)
        row = result.mappings().one()
        await write_audit(
            db,
            user_id=admin_id,
            action="db.insert",
            sql_text=sql,
            params=json.dumps(body.values, ensure_ascii=False, default=str),
            rows_affected=1,
            ip_address=request.client.host if request.client else None,
        )
        await db.commit()
    except Exception as exc:  # noqa: BLE001
        await db.rollback()
        await write_audit(
            db,
            user_id=admin_id,
            action="db.insert",
            sql_text=sql,
            params=json.dumps(body.values, ensure_ascii=False, default=str),
            ip_address=request.client.host if request.client else None,
            error=str(exc),
        )
        await db.commit()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc

    out: dict[str, Any] = {}
    for k, v in row.items():
        out[k] = v.isoformat() if hasattr(v, "isoformat") else v
    return out


@router.patch("/tables/{table}/rows")
async def update_row(
    table: str,
    body: RowMutationRequest,
    request: Request,
    db: Annotated[AsyncSession, Depends(get_db)],
    admin: Annotated[User, Depends(get_current_admin)],
    pk: Annotated[str, Query(description="JSON object of primary key values")],
) -> dict[str, Any]:
    """Update a row identified by primary key query param."""
    admin_id = admin.id
    await _assert_table_exists(db, table)
    try:
        pk_values: dict[str, Any] = json.loads(pk)
    except json.JSONDecodeError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="pk должен быть JSON-объектом",
        ) from exc
    if not body.values or not pk_values:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="Нужны values и pk"
        )

    for c in list(body.values) + list(pk_values):
        _quote_ident(c)

    qtable = _quote_ident(table)
    set_parts = [f"{_quote_ident(c)} = :s{i}" for i, c in enumerate(body.values)]
    where_parts = [f"{_quote_ident(c)} = :p{i}" for i, c in enumerate(pk_values)]
    params: dict[str, Any] = {f"s{i}": v for i, v in enumerate(body.values.values())}
    params.update({f"p{i}": v for i, v in enumerate(pk_values.values())})
    sql = (
        f"UPDATE {qtable} SET {', '.join(set_parts)} "  # noqa: S608
        f"WHERE {' AND '.join(where_parts)} RETURNING *"
    )
    try:
        result = await db.execute(text(sql), params)
        row = result.mappings().one_or_none()
        if row is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Строка не найдена"
            )
        await write_audit(
            db,
            user_id=admin_id,
            action="db.update",
            sql_text=sql,
            params=json.dumps(
                {"pk": pk_values, "values": body.values},
                ensure_ascii=False,
                default=str,
            ),
            rows_affected=1,
            ip_address=request.client.host if request.client else None,
        )
        await db.commit()
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001
        await db.rollback()
        await write_audit(
            db,
            user_id=admin_id,
            action="db.update",
            sql_text=sql,
            params=json.dumps(
                {"pk": pk_values, "values": body.values},
                ensure_ascii=False,
                default=str,
            ),
            ip_address=request.client.host if request.client else None,
            error=str(exc),
        )
        await db.commit()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc

    out: dict[str, Any] = {}
    for k, v in row.items():
        out[k] = v.isoformat() if hasattr(v, "isoformat") else v
    return out


@router.delete("/tables/{table}/rows", status_code=status.HTTP_204_NO_CONTENT)
async def delete_row(
    table: str,
    body: RowDeleteRequest,
    request: Request,
    db: Annotated[AsyncSession, Depends(get_db)],
    admin: Annotated[User, Depends(get_current_admin)],
) -> None:
    """Delete a row by primary key."""
    admin_id = admin.id
    await _assert_table_exists(db, table)
    if not body.pk:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Нужен pk")
    for c in body.pk:
        _quote_ident(c)
    qtable = _quote_ident(table)
    where_parts = [f"{_quote_ident(c)} = :p{i}" for i, c in enumerate(body.pk)]
    params = {f"p{i}": v for i, v in enumerate(body.pk.values())}
    sql = f"DELETE FROM {qtable} WHERE {' AND '.join(where_parts)}"  # noqa: S608
    try:
        result = await db.execute(text(sql), params)
        deleted = int(getattr(result, "rowcount", 0) or 0)
        if deleted == 0:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Строка не найдена"
            )
        await write_audit(
            db,
            user_id=admin_id,
            action="db.delete",
            sql_text=sql,
            params=json.dumps(body.pk, ensure_ascii=False, default=str),
            rows_affected=deleted,
            ip_address=request.client.host if request.client else None,
        )
        await db.commit()
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001
        await db.rollback()
        await write_audit(
            db,
            user_id=admin_id,
            action="db.delete",
            sql_text=sql,
            params=json.dumps(body.pk, ensure_ascii=False, default=str),
            ip_address=request.client.host if request.client else None,
            error=str(exc),
        )
        await db.commit()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc
