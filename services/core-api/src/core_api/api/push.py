"""Web Push subscription routes."""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from core_api.auth.deps import get_current_user
from core_api.db import get_db
from core_api.models import PushSubscription, User
from core_api.schemas import (
    PushSubscriptionDelete,
    PushSubscriptionUpsert,
    PushVapidPublicKeyResponse,
)
from core_api.services.web_push import push_is_configured
from core_api.settings import Settings, get_settings

router = APIRouter(tags=["push"])


@router.get("/push/vapid-public-key", response_model=PushVapidPublicKeyResponse)
async def get_vapid_public_key(
    settings: Annotated[Settings, Depends(get_settings)],
) -> PushVapidPublicKeyResponse:
    """Return the VAPID public key for browser push subscription."""
    if not push_is_configured(settings):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Push-уведомления не настроены на сервере",
        )
    return PushVapidPublicKeyResponse(public_key=settings.vapid_public_key)


@router.put("/push/subscriptions", status_code=status.HTTP_204_NO_CONTENT)
async def upsert_push_subscription(
    body: PushSubscriptionUpsert,
    request: Request,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> None:
    """Register or refresh a browser push subscription for the current user."""
    now = datetime.now(UTC)
    user_agent = request.headers.get("user-agent")

    result = await db.execute(
        select(PushSubscription).where(PushSubscription.endpoint == body.endpoint)
    )
    row = result.scalar_one_or_none()
    if row is None:
        db.add(
            PushSubscription(
                user_id=user.id,
                endpoint=body.endpoint,
                p256dh=body.p256dh,
                auth=body.auth,
                user_agent=user_agent,
                created_at=now,
                updated_at=now,
            )
        )
    else:
        row.user_id = user.id
        row.p256dh = body.p256dh
        row.auth = body.auth
        row.user_agent = user_agent
        row.updated_at = now

    await db.commit()


@router.delete("/push/subscriptions", status_code=status.HTTP_204_NO_CONTENT)
async def delete_push_subscription(
    body: PushSubscriptionDelete,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> None:
    """Remove a browser push subscription for the current user."""
    result = await db.execute(
        select(PushSubscription).where(
            PushSubscription.endpoint == body.endpoint,
            PushSubscription.user_id == user.id,
        )
    )
    row = result.scalar_one_or_none()
    if row is not None:
        await db.delete(row)
        await db.commit()
