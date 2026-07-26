"""Public catalogue of subscription plans (landing / marketing)."""

from __future__ import annotations

from typing import Annotated, Any

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from core_api.db import get_db
from core_api.models import Plan

router = APIRouter(prefix="/plans", tags=["plans"])


class PublicPlanLimitItem(BaseModel):
    """One numeric limit on a public plan."""

    limit_key: str
    limit_value: int


class PublicPlanItem(BaseModel):
    """Marketing-facing plan row for the landing and pricing UI."""

    id: int
    slug: str
    title: str
    price_rub_month: int
    description: str
    sort_order: int
    badge: str | None = None
    features: list[str] = Field(default_factory=list)
    limits: list[PublicPlanLimitItem] = Field(default_factory=list)


class PublicPlanListResponse(BaseModel):
    """List of public active plans."""

    items: list[PublicPlanItem]


def _features_list(raw: Any) -> list[str]:
    if raw is None:
        return []
    if isinstance(raw, list):
        return [str(item).strip() for item in raw if str(item).strip()]
    return []


@router.get("", response_model=PublicPlanListResponse)
async def list_public_plans(
    db: Annotated[AsyncSession, Depends(get_db)],
) -> PublicPlanListResponse:
    """Return active public plans ordered for marketing display.

    No auth — used by the marketing landing on log-book.tech.
    """
    result = await db.execute(
        select(Plan)
        .where(Plan.is_active.is_(True), Plan.is_public.is_(True))
        .options(selectinload(Plan.limits))
        .order_by(Plan.sort_order.asc(), Plan.id.asc())
    )
    plans = result.scalars().unique().all()
    items: list[PublicPlanItem] = []
    for plan in plans:
        limits = sorted(plan.limits, key=lambda row: row.limit_key)
        items.append(
            PublicPlanItem(
                id=plan.id,
                slug=plan.slug,
                title=plan.title,
                price_rub_month=plan.price_rub_month,
                description=plan.description or "",
                sort_order=plan.sort_order,
                badge=plan.badge,
                features=_features_list(plan.features),
                limits=[
                    PublicPlanLimitItem(
                        limit_key=row.limit_key,
                        limit_value=row.limit_value,
                    )
                    for row in limits
                ],
            )
        )
    return PublicPlanListResponse(items=items)
