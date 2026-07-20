"""Auth HTTP routes."""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, status
from jose import JWTError
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from core_api.auth.deps import get_current_user
from core_api.auth.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    verify_password,
)
from core_api.db import get_db
from core_api.models import RevokedAccessJti, User, UserSession
from core_api.schemas import (
    LoginRequest,
    LogoutRequest,
    MeResponse,
    RefreshRequest,
    TokenPair,
)
from core_api.settings import Settings, get_settings

router = APIRouter(tags=["auth"])


@router.post("/auth/login", response_model=TokenPair)
async def login(
    body: LoginRequest,
    request: Request,
    db: Annotated[AsyncSession, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> TokenPair:
    """Authenticate with email/password and issue JWT pair."""
    result = await db.execute(select(User).where(User.email == body.email.lower()))
    user = result.scalar_one_or_none()
    if user is None or not verify_password(body.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )
    if not user.is_active or user.status != "active":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User is not active",
        )

    access, _ = create_access_token(user_id=user.id, settings=settings)
    refresh, _ = create_refresh_token(user_id=user.id, settings=settings)
    now = datetime.now(UTC).replace(tzinfo=None)
    client = request.client.host if request.client else None
    db.add(
        UserSession(
            user_id=user.id,
            refresh_token=refresh,
            device_info=request.headers.get("user-agent"),
            ip_address=client,
            is_active=True,
            created_at=now,
            last_active=now,
        )
    )
    await db.commit()
    return TokenPair(access_token=access, refresh_token=refresh)


@router.post("/auth/refresh", response_model=TokenPair)
async def refresh(
    body: RefreshRequest,
    db: Annotated[AsyncSession, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> TokenPair:
    """Rotate tokens using a valid refresh token."""
    try:
        payload = decode_token(body.refresh_token, settings)
    except JWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid refresh token",
        ) from exc

    if payload.get("type") != "refresh":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token type",
        )

    result = await db.execute(
        select(UserSession).where(
            UserSession.refresh_token == body.refresh_token,
            UserSession.is_active.is_(True),
        )
    )
    session = result.scalar_one_or_none()
    if session is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session not found",
        )

    try:
        user_id = int(payload["sub"])
    except (KeyError, TypeError, ValueError) as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid subject",
        ) from exc

    access, _ = create_access_token(user_id=user_id, settings=settings)
    new_refresh, _ = create_refresh_token(user_id=user_id, settings=settings)
    session.refresh_token = new_refresh
    session.last_active = datetime.now(UTC).replace(tzinfo=None)
    await db.commit()
    return TokenPair(access_token=access, refresh_token=new_refresh)


@router.post("/auth/logout", status_code=status.HTTP_204_NO_CONTENT)
async def logout(
    body: LogoutRequest,
    db: Annotated[AsyncSession, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> None:
    """Invalidate refresh session and optionally revoke access JTI."""
    if body.refresh_token:
        result = await db.execute(
            select(UserSession).where(UserSession.refresh_token == body.refresh_token)
        )
        session = result.scalar_one_or_none()
        if session is not None:
            session.is_active = False

    if body.access_token:
        try:
            payload = decode_token(body.access_token, settings)
            jti = payload.get("jti")
            exp = payload.get("exp")
            if isinstance(jti, str) and isinstance(exp, int | float):
                db.add(
                    RevokedAccessJti(
                        jti=jti,
                        expires_at=datetime.fromtimestamp(float(exp), tz=UTC),
                    )
                )
        except JWTError:
            pass

    await db.commit()


@router.get("/me", response_model=MeResponse)
async def me(user: Annotated[User, Depends(get_current_user)]) -> User:
    """Return the current authenticated user."""
    return user
