"""Plan catalogue CRUD for platform admins."""

from __future__ import annotations

import json
import re
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from admin_api.audit import write_audit
from admin_api.db import get_db
from admin_api.deps import get_current_admin
from admin_api.models import Plan, PlanLimit, User
from admin_api.schemas import (
    PlanItem,
    PlanLimitItem,
    PlanListResponse,
    PlanPatchRequest,
    PlanUpsertRequest,
)

router = APIRouter(prefix="/plans", tags=["plans"])

KNOWN_LIMIT_KEYS: frozenset[str] = frozenset(
    {
        "max_audio_hours_month",
        "max_documents_per_folder",
        "max_chat_requests_month",
        "max_folder_chat_requests_month",
        "max_meeting_duration_minutes",
        "max_upload_mb",
        "retention_days",
        "allow_team_company",
    }
)
_SLUG_RE = re.compile(r"^[a-z0-9][a-z0-9_-]{1,63}$")
_PROTECTED_SLUGS = frozenset({"free"})


def _normalize_slug(raw: str) -> str:
    slug = raw.strip().lower()
    if not _SLUG_RE.match(slug):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="slug: используйте a-z, 0-9, _ или - (2–64 символа)",
        )
    return slug


def _normalize_features(features: list[str] | None) -> list[str]:
    if not features:
        return []
    cleaned: list[str] = []
    for item in features:
        text = item.strip()
        if text:
            cleaned.append(text[:200])
    return cleaned[:40]


def _validate_limits(limits: dict[str, int]) -> dict[str, int]:
    cleaned: dict[str, int] = {}
    for key, value in limits.items():
        if key not in KNOWN_LIMIT_KEYS:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Неизвестный limit_key: {key}",
            )
        cleaned[key] = int(value)
    return cleaned


async def _users_count(db: AsyncSession, plan_id: int) -> int:
    result = await db.execute(
        select(func.count()).select_from(User).where(User.plan_id == plan_id)
    )
    return int(result.scalar_one() or 0)


async def _load_limits(db: AsyncSession, plan_id: int) -> list[PlanLimitItem]:
    result = await db.execute(
        select(PlanLimit)
        .where(PlanLimit.plan_id == plan_id)
        .order_by(PlanLimit.limit_key.asc())
    )
    rows = result.scalars().all()
    return [
        PlanLimitItem(limit_key=row.limit_key, limit_value=row.limit_value)
        for row in rows
    ]


def _features_list(raw: Any) -> list[str]:
    if raw is None:
        return []
    if isinstance(raw, list):
        return [str(item) for item in raw]
    return []


async def _to_item(db: AsyncSession, plan: Plan) -> PlanItem:
    return PlanItem(
        id=plan.id,
        title=plan.title,
        slug=plan.slug,
        price_rub_month=plan.price_rub_month,
        is_active=plan.is_active,
        description=plan.description or "",
        sort_order=plan.sort_order,
        is_public=plan.is_public,
        badge=plan.badge,
        features=_features_list(plan.features),
        limits=await _load_limits(db, plan.id),
        users_count=await _users_count(db, plan.id),
    )


async def _upsert_limits(
    db: AsyncSession,
    *,
    plan_id: int,
    limits: dict[str, int],
) -> None:
    for key, value in limits.items():
        result = await db.execute(
            select(PlanLimit).where(
                PlanLimit.plan_id == plan_id,
                PlanLimit.limit_key == key,
            )
        )
        row = result.scalar_one_or_none()
        if row is None:
            db.add(
                PlanLimit(plan_id=plan_id, limit_key=key, limit_value=value),
            )
        else:
            row.limit_value = value


async def _ensure_unique_slug(
    db: AsyncSession,
    slug: str,
    *,
    exclude_id: int | None = None,
) -> None:
    stmt = select(Plan.id).where(Plan.slug == slug)
    if exclude_id is not None:
        stmt = stmt.where(Plan.id != exclude_id)
    taken = (await db.execute(stmt)).scalar_one_or_none()
    if taken is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Тариф с таким slug уже существует",
        )


@router.get("", response_model=PlanListResponse)
async def list_plans(
    db: Annotated[AsyncSession, Depends(get_db)],
    _admin: Annotated[User, Depends(get_current_admin)],
) -> PlanListResponse:
    """List all plans ordered by sort_order then id."""
    result = await db.execute(
        select(Plan).order_by(Plan.sort_order.asc(), Plan.id.asc())
    )
    plans = result.scalars().all()
    items = [await _to_item(db, plan) for plan in plans]
    return PlanListResponse(items=items)


@router.get("/{plan_id}", response_model=PlanItem)
async def get_plan(
    plan_id: int,
    db: Annotated[AsyncSession, Depends(get_db)],
    _admin: Annotated[User, Depends(get_current_admin)],
) -> PlanItem:
    """Get one plan by id."""
    plan = await db.get(Plan, plan_id)
    if plan is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Тариф не найден",
        )
    return await _to_item(db, plan)


@router.post("", response_model=PlanItem, status_code=status.HTTP_201_CREATED)
async def create_plan(
    body: PlanUpsertRequest,
    request: Request,
    db: Annotated[AsyncSession, Depends(get_db)],
    admin: Annotated[User, Depends(get_current_admin)],
) -> PlanItem:
    """Create a plan and upsert known limits."""
    slug = _normalize_slug(body.slug)
    await _ensure_unique_slug(db, slug)
    limits = _validate_limits(body.limits)
    features = _normalize_features(body.features)

    plan = Plan(
        title=body.title.strip(),
        slug=slug,
        price_rub_month=body.price_rub_month,
        is_active=body.is_active,
        description=body.description.strip(),
        sort_order=body.sort_order,
        is_public=body.is_public,
        badge=(body.badge.strip() if body.badge else None) or None,
        features=features,
    )
    db.add(plan)
    await db.flush()
    if limits:
        await _upsert_limits(db, plan_id=plan.id, limits=limits)

    await write_audit(
        db,
        user_id=admin.id,
        action="plans.create",
        params=json.dumps({"plan_id": plan.id, "slug": slug}, ensure_ascii=False),
        ip_address=request.client.host if request.client else None,
    )
    await db.commit()
    await db.refresh(plan)
    return await _to_item(db, plan)


@router.patch("/{plan_id}", response_model=PlanItem)
async def patch_plan(
    plan_id: int,
    body: PlanPatchRequest,
    request: Request,
    db: Annotated[AsyncSession, Depends(get_db)],
    admin: Annotated[User, Depends(get_current_admin)],
) -> PlanItem:
    """Update plan fields and/or limits."""
    plan = await db.get(Plan, plan_id)
    if plan is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Тариф не найден",
        )

    if body.slug is not None:
        slug = _normalize_slug(body.slug)
        await _ensure_unique_slug(db, slug, exclude_id=plan.id)
        plan.slug = slug
    if body.title is not None:
        plan.title = body.title.strip()
    if body.price_rub_month is not None:
        plan.price_rub_month = body.price_rub_month
    if body.is_active is not None:
        plan.is_active = body.is_active
    if body.description is not None:
        plan.description = body.description.strip()
    if body.sort_order is not None:
        plan.sort_order = body.sort_order
    if body.is_public is not None:
        plan.is_public = body.is_public
    if body.badge is not None:
        plan.badge = body.badge.strip() or None
    if body.features is not None:
        plan.features = _normalize_features(body.features)
    if body.limits is not None:
        await _upsert_limits(
            db,
            plan_id=plan.id,
            limits=_validate_limits(body.limits),
        )

    await write_audit(
        db,
        user_id=admin.id,
        action="plans.patch",
        params=json.dumps(
            {"plan_id": plan.id, "fields": body.model_dump(exclude_unset=True)},
            ensure_ascii=False,
            default=str,
        ),
        ip_address=request.client.host if request.client else None,
    )
    await db.commit()
    await db.refresh(plan)
    return await _to_item(db, plan)


@router.delete("/{plan_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_plan(
    plan_id: int,
    request: Request,
    db: Annotated[AsyncSession, Depends(get_db)],
    admin: Annotated[User, Depends(get_current_admin)],
) -> None:
    """Hard-delete a plan when no users reference it."""
    plan = await db.get(Plan, plan_id)
    if plan is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Тариф не найден",
        )
    if plan.slug in _PROTECTED_SLUGS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Тариф free нельзя удалить",
        )
    users = await _users_count(db, plan.id)
    if users > 0:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                f"На тарифе {users} пользователь(ей). "
                "Сначала переведите их или выключите is_active."
            ),
        )

    await db.execute(delete(PlanLimit).where(PlanLimit.plan_id == plan.id))
    await db.delete(plan)
    await write_audit(
        db,
        user_id=admin.id,
        action="plans.delete",
        params=json.dumps({"plan_id": plan_id, "slug": plan.slug}, ensure_ascii=False),
        ip_address=request.client.host if request.client else None,
    )
    await db.commit()
