"""Analytics dashboard routes."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select, text
from sqlalchemy.ext.asyncio import AsyncSession

from admin_api.db import get_db
from admin_api.deps import get_current_admin
from admin_api.models import Plan, User
from admin_api.schemas import (
    AnalyticsOverview,
    AnalyticsResponse,
    PlanBreakdownItem,
    TimeseriesPoint,
)

router = APIRouter(prefix="/analytics", tags=["analytics"])


@router.get("/overview", response_model=AnalyticsResponse)
async def analytics_overview(
    db: Annotated[AsyncSession, Depends(get_db)],
    _admin: Annotated[User, Depends(get_current_admin)],
    days: Annotated[int, Query(ge=1, le=90)] = 30,
) -> AnalyticsResponse:
    """Return KPI counts, timeseries, and plan breakdown."""
    users_total = int(
        (await db.execute(select(func.count()).select_from(User))).scalar_one(),
    )
    users_active = int(
        (
            await db.execute(
                select(func.count()).select_from(User).where(User.is_active.is_(True)),
            )
        ).scalar_one(),
    )
    users_admins = int(
        (
            await db.execute(
                select(func.count())
                .select_from(User)
                .where(User.is_platform_admin.is_(True)),
            )
        ).scalar_one(),
    )

    async def _count_table(table: str) -> int:
        result = await db.execute(text(f"SELECT COUNT(*) FROM {table}"))  # noqa: S608
        return int(result.scalar_one())

    documents_total = await _count_table("documents")
    transcriptions_total = await _count_table("transcriptions")
    companies_total = await _count_table("companies")
    folders_total = await _count_table("folders")

    overview = AnalyticsOverview(
        users_total=users_total,
        users_active=users_active,
        users_admins=users_admins,
        documents_total=documents_total,
        transcriptions_total=transcriptions_total,
        companies_total=companies_total,
        folders_total=folders_total,
    )

    # documents.created_at is timestamp without time zone (naive)
    since_naive = datetime.now(UTC).replace(tzinfo=None) - timedelta(days=days)
    # users.terms_accepted_at is timestamptz
    since_aware = datetime.now(UTC) - timedelta(days=days)

    reg_rows = (
        await db.execute(
            text(
                """
                SELECT DATE(terms_accepted_at AT TIME ZONE 'UTC') AS d,
                       COUNT(*)::int AS c
                FROM users
                WHERE terms_accepted_at IS NOT NULL
                  AND terms_accepted_at >= :since
                GROUP BY 1
                ORDER BY 1
                """,
            ),
            {"since": since_aware},
        )
    ).all()
    registrations = [
        TimeseriesPoint(date=str(row.d), count=int(row.c)) for row in reg_rows
    ]

    doc_rows = (
        await db.execute(
            text(
                """
                SELECT DATE(created_at) AS d, COUNT(*)::int AS c
                FROM documents
                WHERE created_at >= :since
                GROUP BY 1
                ORDER BY 1
                """,
            ),
            {"since": since_naive},
        )
    ).all()
    document_uploads = [
        TimeseriesPoint(date=str(row.d), count=int(row.c)) for row in doc_rows
    ]

    plan_rows = (
        await db.execute(
            select(
                Plan.id,
                Plan.slug,
                Plan.title,
                Plan.price_rub_month,
                func.count(User.id),
            )
            .outerjoin(User, User.plan_id == Plan.id)
            .group_by(Plan.id, Plan.slug, Plan.title, Plan.price_rub_month)
            .order_by(Plan.id),
        )
    ).all()
    plans: list[PlanBreakdownItem] = []
    revenue_rub_month = 0
    for pid, slug, title, price, cnt in plan_rows:
        users = int(cnt)
        price_rub = int(price)
        # Owner is internal — exclude from revenue.
        line_revenue = 0 if slug == "owner" else price_rub * users
        if slug != "owner":
            revenue_rub_month += line_revenue
        plans.append(
            PlanBreakdownItem(
                plan_id=int(pid),
                slug=slug,
                title=title,
                users=users,
                price_rub_month=price_rub,
                revenue_rub_month=line_revenue,
            ),
        )

    return AnalyticsResponse(
        overview=overview,
        registrations=registrations,
        document_uploads=document_uploads,
        plans=plans,
        revenue_rub_month=revenue_rub_month,
    )
