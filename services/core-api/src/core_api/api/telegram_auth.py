"""Telegram account linking via bot deep-link (not OAuth login)."""

from __future__ import annotations

import secrets
from datetime import UTC, datetime, timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, Header, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from core_api.api.auth import _issue_session_tokens
from core_api.auth.deps import get_current_user
from core_api.db import get_db
from core_api.models import OAuthState, User, UserIdentity
from core_api.schemas import (
    TelegramConfirmRequest,
    TelegramLinkStartResponse,
    TelegramSessionRequest,
    TelegramSessionResponse,
)
from core_api.settings import Settings, get_settings

router = APIRouter(tags=["auth-telegram"])

PROVIDER_TELEGRAM = "telegram"
LINK_MODE = "telegram_link"
LINK_VERIFIER_PLACEHOLDER = "telegram-link"


def _require_bot_secret(
    settings: Settings,
    *,
    x_telegram_bot_secret: str | None,
) -> None:
    expected = settings.telegram_bot_internal_secret.strip()
    if not expected:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Telegram bot secret не настроен",
        )
    if not x_telegram_bot_secret or x_telegram_bot_secret != expected:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Неверный секрет бота",
        )


def _require_bot_username(settings: Settings) -> str:
    username = settings.telegram_bot_username.strip().lstrip("@")
    if not username:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Telegram-бот не настроен",
        )
    return username


def _telegram_handle(username: str | None, telegram_user_id: str) -> str:
    cleaned = (username or "").strip().lstrip("@")
    if cleaned:
        return f"@{cleaned}"
    return f"id{telegram_user_id}"


async def _issue_telegram_session(
    *,
    user: User,
    handle: str,
    request: Request,
    db: AsyncSession,
    settings: Settings,
) -> TelegramSessionResponse:
    tokens = await _issue_session_tokens(
        user=user,
        request=request,
        db=db,
        settings=settings,
    )
    return TelegramSessionResponse(
        access_token=tokens.access_token,
        refresh_token=tokens.refresh_token,
        session_id=tokens.session_id or 0,
        user_id=user.id,
        email=user.email,
        handle=handle,
    )


@router.post("/me/telegram/link", response_model=TelegramLinkStartResponse)
async def start_telegram_link(
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> TelegramLinkStartResponse:
    """Create a short-lived deep-link token to bind Telegram in the bot."""
    bot_username = _require_bot_username(settings)

    existing = await db.execute(
        select(UserIdentity).where(
            UserIdentity.user_id == user.id,
            UserIdentity.provider == PROVIDER_TELEGRAM,
        )
    )
    if existing.scalar_one_or_none() is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Telegram уже привязан",
        )

    # Drop previous unused link tokens for this user
    old = await db.execute(
        select(OAuthState).where(
            OAuthState.user_id == user.id,
            OAuthState.mode == LINK_MODE,
        )
    )
    for row in old.scalars().all():
        await db.delete(row)

    token = secrets.token_urlsafe(24)
    ttl = max(60, settings.telegram_link_ttl_seconds)
    db.add(
        OAuthState(
            state=token,
            code_verifier=LINK_VERIFIER_PLACEHOLDER,
            mode=LINK_MODE,
            user_id=user.id,
            device_id=None,
            expires_at=datetime.now(UTC) + timedelta(seconds=ttl),
        )
    )
    await db.commit()

    return TelegramLinkStartResponse(
        deep_link=f"https://t.me/{bot_username}?start={token}",
        bot_username=bot_username,
        expires_in_seconds=ttl,
    )


@router.post(
    "/auth/telegram/confirm",
    response_model=TelegramSessionResponse,
)
async def confirm_telegram_link(
    body: TelegramConfirmRequest,
    request: Request,
    db: Annotated[AsyncSession, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
    x_telegram_bot_secret: Annotated[str | None, Header()] = None,
) -> TelegramSessionResponse:
    """Bot endpoint: consume link token and bind Telegram identity."""
    _require_bot_secret(settings, x_telegram_bot_secret=x_telegram_bot_secret)

    state_result = await db.execute(
        select(OAuthState).where(
            OAuthState.state == body.token,
            OAuthState.mode == LINK_MODE,
        )
    )
    state = state_result.scalar_one_or_none()
    if state is None or state.user_id is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Ссылка для привязки недействительна",
        )
    expires = state.expires_at
    if expires.tzinfo is None:
        expires = expires.replace(tzinfo=UTC)
    if expires < datetime.now(UTC):
        await db.delete(state)
        await db.commit()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Ссылка для привязки истекла",
        )

    user_result = await db.execute(select(User).where(User.id == state.user_id))
    user = user_result.scalar_one_or_none()
    await db.delete(state)
    if user is None or not user.is_active or user.status != "active":
        await db.commit()
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Пользователь неактивен",
        )

    tg_uid = body.telegram_user_id.strip()
    handle = _telegram_handle(body.telegram_username, tg_uid)

    taken = await db.execute(
        select(UserIdentity).where(
            UserIdentity.provider == PROVIDER_TELEGRAM,
            UserIdentity.provider_user_id == tg_uid,
        )
    )
    existing_tg = taken.scalar_one_or_none()
    if existing_tg is not None and existing_tg.user_id != user.id:
        await db.commit()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Этот Telegram уже привязан к другому аккаунту",
        )

    own = await db.execute(
        select(UserIdentity).where(
            UserIdentity.user_id == user.id,
            UserIdentity.provider == PROVIDER_TELEGRAM,
        )
    )
    own_identity = own.scalar_one_or_none()

    if existing_tg is not None:
        existing_tg.email = handle
    elif own_identity is not None:
        await db.commit()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="К аккаунту уже привязан другой Telegram",
        )
    else:
        db.add(
            UserIdentity(
                user_id=user.id,
                provider=PROVIDER_TELEGRAM,
                provider_user_id=tg_uid,
                email=handle,
            )
        )

    try:
        await db.flush()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Не удалось привязать Telegram",
        ) from None

    response = await _issue_telegram_session(
        user=user,
        handle=handle,
        request=request,
        db=db,
        settings=settings,
    )
    await db.commit()
    return response


@router.post(
    "/auth/telegram/session",
    response_model=TelegramSessionResponse,
)
async def telegram_session(
    body: TelegramSessionRequest,
    request: Request,
    db: Annotated[AsyncSession, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
    x_telegram_bot_secret: Annotated[str | None, Header()] = None,
) -> TelegramSessionResponse:
    """Bot endpoint: issue JWT for a linked Telegram user (limits via API)."""
    _require_bot_secret(settings, x_telegram_bot_secret=x_telegram_bot_secret)

    tg_uid = body.telegram_user_id.strip()
    result = await db.execute(
        select(UserIdentity).where(
            UserIdentity.provider == PROVIDER_TELEGRAM,
            UserIdentity.provider_user_id == tg_uid,
        )
    )
    identity = result.scalar_one_or_none()
    if identity is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Telegram не привязан",
        )

    user_result = await db.execute(select(User).where(User.id == identity.user_id))
    user = user_result.scalar_one_or_none()
    if user is None or not user.is_active or user.status != "active":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Пользователь неактивен",
        )

    handle = identity.email or _telegram_handle(None, tg_uid)
    response = await _issue_telegram_session(
        user=user,
        handle=handle,
        request=request,
        db=db,
        settings=settings,
    )
    await db.commit()
    return response


@router.delete(
    "/me/identities/telegram",
    status_code=status.HTTP_204_NO_CONTENT,
)
async def unlink_telegram(
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> None:
    """Unlink Telegram identity from the current user."""
    result = await db.execute(
        select(UserIdentity).where(
            UserIdentity.user_id == user.id,
            UserIdentity.provider == PROVIDER_TELEGRAM,
        )
    )
    identity = result.scalar_one_or_none()
    if identity is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Telegram не привязан",
        )

    await db.delete(identity)
    await db.commit()
