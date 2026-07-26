"""Authenticated profile update routes."""

from __future__ import annotations

import asyncio
from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from fastapi.responses import FileResponse
from logbook_common.rate_limit import RateLimitExceeded, enforce_rate_limit
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from core_api.auth.deps import get_current_user
from core_api.auth.registration import (
    OTP_MAX_ATTEMPTS,
    OTP_TTL,
    generate_otp_code,
    hash_otp_code,
    is_otp_expired,
    is_resend_allowed,
    log_otp_delivery,
    otp_expires_at,
    verify_otp_code,
)
from core_api.avatar_image import (
    AVATAR_MAX_UPLOAD_BYTES,
    AvatarImageError,
    process_avatar_image,
)
from core_api.broker import enqueue_send_otp
from core_api.db import get_db
from core_api.media import (
    avatar_url_for_user,
    build_avatar_key,
    delete_bytes,
    media_path,
    save_bytes,
)
from core_api.models import EmailChangeChallenge, User
from core_api.realtime import get_redis_for_rate_limit
from core_api.schemas import (
    EmailChangeStartRequest,
    EmailChangeVerifyRequest,
    MeResponse,
    RegisterStartResponse,
    UpdateProfileRequest,
)
from core_api.settings import Settings, get_settings

router = APIRouter(tags=["profile"])


def _dev_code_payload(code: str, settings: Settings) -> str | None:
    if settings.environment.lower() in {"production", "prod"}:
        return None
    return code


@router.patch("/me", response_model=MeResponse)
async def update_profile(
    body: UpdateProfileRequest,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> User:
    """Update the current user's given name and surname."""
    user.name = body.name.strip()
    user.surname = body.surname.strip()
    if not user.name or not user.surname:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Имя и фамилия обязательны",
        )
    await db.commit()
    await db.refresh(user)
    return user


@router.post("/me/avatar", response_model=MeResponse)
async def upload_avatar(
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
    file: Annotated[UploadFile, File()],
) -> User:
    """Upload, compress, and store the current user's avatar as WebP."""
    redis = await get_redis_for_rate_limit()
    try:
        await enforce_rate_limit(
            key=f"avatar:user:{user.id}",
            limit=settings.avatar_upload_rate_limit,
            window_seconds=settings.avatar_upload_rate_window_seconds,
            redis=redis,
            detail="Слишком много загрузок аватара. Подождите немного.",
        )
    except RateLimitExceeded as exc:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=exc.detail,
        ) from exc

    raw = await file.read(AVATAR_MAX_UPLOAD_BYTES + 1)
    try:
        processed = await asyncio.to_thread(process_avatar_image, raw)
    except AvatarImageError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc

    key = build_avatar_key(user.id)
    _path, digest = await save_bytes(settings.media_root, key, processed.data)
    user.avatar_url = avatar_url_for_user(user.id, version=digest)
    await db.commit()
    await db.refresh(user)
    return user


@router.delete("/me/avatar", response_model=MeResponse)
async def delete_avatar(
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> User:
    """Remove the current user's avatar file and clear ``avatar_url``."""
    key = build_avatar_key(user.id)
    await delete_bytes(settings.media_root, key)
    user.avatar_url = ""
    await db.commit()
    await db.refresh(user)
    return user


@router.get("/users/{user_id}/avatar")
async def get_user_avatar(
    user_id: int,
    settings: Annotated[Settings, Depends(get_settings)],
) -> FileResponse:
    """Serve a stored avatar image.

    Public on purpose: ``<img src>`` cannot send Bearer tokens. Avatars are
    non-sensitive 256px WebP thumbnails addressed by opaque numeric ids.
    """
    key = build_avatar_key(user_id)
    try:
        path = media_path(settings.media_root, key)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Аватар не найден",
        ) from exc
    exists = await asyncio.to_thread(path.is_file)
    if not exists:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Аватар не найден",
        )
    return FileResponse(
        path,
        media_type="image/webp",
        headers={"Cache-Control": "public, max-age=86400"},
    )


@router.post("/me/email/change", response_model=RegisterStartResponse)
async def email_change_start(
    body: EmailChangeStartRequest,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> RegisterStartResponse:
    """Start changing email: send a 15-minute OTP to the new address."""
    new_email = str(body.email).lower()
    if new_email == user.email.lower():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Это уже ваш текущий email",
        )

    taken = await db.execute(select(User.id).where(User.email == new_email))
    if taken.scalar_one_or_none() is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Email уже занят",
        )

    now = datetime.now(UTC)
    code = generate_otp_code()
    code_hash = hash_otp_code(code, secret=settings.jwt_secret)
    expires_at = otp_expires_at(now=now)

    result = await db.execute(
        select(EmailChangeChallenge).where(EmailChangeChallenge.user_id == user.id)
    )
    challenge = result.scalar_one_or_none()
    if challenge is None:
        db.add(
            EmailChangeChallenge(
                user_id=user.id,
                new_email=new_email,
                code_hash=code_hash,
                expires_at=expires_at,
                verify_attempts=0,
                last_sent_at=now,
            )
        )
    else:
        if challenge.new_email == new_email and not is_resend_allowed(
            challenge.last_sent_at, now=now
        ):
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Подождите, прежде чем запросить новый код",
            )
        challenge.new_email = new_email
        challenge.code_hash = code_hash
        challenge.expires_at = expires_at
        challenge.verify_attempts = 0
        challenge.last_sent_at = now

    log_otp_delivery(email=new_email, code=code)
    await enqueue_send_otp(
        db,
        email=new_email,
        code=code,
        purpose="email_change",
        expires_minutes=int(OTP_TTL.total_seconds() // 60),
    )
    await db.commit()
    return RegisterStartResponse(
        email=new_email,
        expires_in_seconds=int(OTP_TTL.total_seconds()),
        message="Код подтверждения отправлен",
        dev_code=_dev_code_payload(code, settings),
    )


@router.post("/me/email/resend", response_model=RegisterStartResponse)
async def email_change_resend(
    body: EmailChangeStartRequest,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> RegisterStartResponse:
    """Resend OTP for an open email-change challenge."""
    new_email = str(body.email).lower()
    result = await db.execute(
        select(EmailChangeChallenge).where(EmailChangeChallenge.user_id == user.id)
    )
    challenge = result.scalar_one_or_none()
    if challenge is None or challenge.new_email != new_email:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Заявка на смену email не найдена",
        )

    now = datetime.now(UTC)
    if not is_resend_allowed(challenge.last_sent_at, now=now):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Подождите, прежде чем запросить новый код",
        )

    code = generate_otp_code()
    challenge.code_hash = hash_otp_code(code, secret=settings.jwt_secret)
    challenge.expires_at = otp_expires_at(now=now)
    challenge.verify_attempts = 0
    challenge.last_sent_at = now
    log_otp_delivery(email=new_email, code=code)
    await enqueue_send_otp(
        db,
        email=new_email,
        code=code,
        purpose="email_change",
        expires_minutes=int(OTP_TTL.total_seconds() // 60),
    )
    await db.commit()
    return RegisterStartResponse(
        email=new_email,
        expires_in_seconds=int(OTP_TTL.total_seconds()),
        message="Код подтверждения отправлен",
        dev_code=_dev_code_payload(code, settings),
    )


@router.post("/me/email/verify", response_model=MeResponse)
async def email_change_verify(
    body: EmailChangeVerifyRequest,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> User:
    """Verify OTP and apply the new email address."""
    new_email = str(body.email).lower()
    code = body.code.strip()

    result = await db.execute(
        select(EmailChangeChallenge).where(EmailChangeChallenge.user_id == user.id)
    )
    challenge = result.scalar_one_or_none()
    if challenge is None or challenge.new_email != new_email:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Заявка на смену email не найдена",
        )

    now = datetime.now(UTC)
    if is_otp_expired(challenge.expires_at, now=now):
        raise HTTPException(
            status_code=status.HTTP_410_GONE,
            detail="Срок действия кода истёк",
        )
    if challenge.verify_attempts >= OTP_MAX_ATTEMPTS:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Слишком много попыток подтверждения",
        )

    if not verify_otp_code(code, challenge.code_hash, secret=settings.jwt_secret):
        challenge.verify_attempts += 1
        await db.commit()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Неверный код подтверждения",
        )

    taken = await db.execute(
        select(User.id).where(User.email == new_email, User.id != user.id)
    )
    if taken.scalar_one_or_none() is not None:
        await db.delete(challenge)
        await db.commit()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Email уже занят",
        )

    user.email = new_email
    await db.delete(challenge)
    await db.commit()
    await db.refresh(user)
    return user
