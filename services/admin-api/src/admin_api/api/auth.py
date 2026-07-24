"""Admin auth routes."""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from fastapi.responses import JSONResponse
from jose import JWTError
from logbook_common.rate_limit import RateLimitExceeded, enforce_rate_limit
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from admin_api.audit import write_audit
from admin_api.cookies import (
    clear_refresh_cookie,
    read_refresh_token,
    set_refresh_cookie,
)
from admin_api.db import get_db
from admin_api.deps import get_current_admin
from admin_api.models import AdminSession, User
from admin_api.schemas import (
    LoginRequest,
    LogoutRequest,
    MeResponse,
    RefreshRequest,
    TokenPair,
)
from admin_api.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    verify_password,
)
from admin_api.settings import Settings, get_settings

router = APIRouter(prefix="/auth", tags=["auth"])


def _token_response(
    tokens: TokenPair,
    *,
    request: Request,
    settings: Settings,
) -> JSONResponse:
    """Return tokens as JSON and set HttpOnly refresh cookie."""
    response = JSONResponse(content=tokens.model_dump())
    set_refresh_cookie(
        response,
        request=request,
        token=tokens.refresh_token,
        max_age_seconds=settings.jwt_refresh_ttl_days * 24 * 60 * 60,
        environment=settings.environment,
    )
    return response


async def _issue_tokens(
    *,
    user: User,
    request: Request,
    db: AsyncSession,
    settings: Settings,
) -> TokenPair:
    now = datetime.now(UTC)
    client = request.client.host if request.client else None
    session = AdminSession(
        user_id=user.id,
        refresh_token="",
        device_info=request.headers.get("user-agent"),
        ip_address=client,
        is_active=True,
        created_at=now,
        last_active=now,
    )
    db.add(session)
    await db.flush()

    access = create_access_token(
        user_id=user.id,
        session_id=session.id,
        settings=settings,
    )
    refresh = create_refresh_token(
        user_id=user.id,
        session_id=session.id,
        settings=settings,
    )
    session.refresh_token = refresh
    return TokenPair(
        access_token=access,
        refresh_token=refresh,
        session_id=session.id,
    )


@router.post("/login", response_model=TokenPair)
async def login(
    body: LoginRequest,
    request: Request,
    db: Annotated[AsyncSession, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> JSONResponse:
    """Authenticate a platform admin with email/password."""
    email = body.email.lower().strip()
    client = request.client.host if request.client else "unknown"
    try:
        await enforce_rate_limit(
            key=f"admin-auth:ip:{client}",
            limit=settings.auth_login_rate_limit,
            window_seconds=settings.auth_login_rate_window_seconds,
            redis=None,
        )
        await enforce_rate_limit(
            key=f"admin-auth:email:{email}",
            limit=max(5, settings.auth_login_rate_limit // 2),
            window_seconds=settings.auth_login_rate_window_seconds,
            redis=None,
            detail="Слишком много попыток. Подождите.",
        )
    except RateLimitExceeded as exc:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=exc.detail,
        ) from exc

    result = await db.execute(select(User).where(User.email == email))
    user = result.scalar_one_or_none()
    ip = request.client.host if request.client else None

    if (
        user is None
        or not user.is_active
        or not user.is_platform_admin
        or not user.password_hash
        or not verify_password(body.password, user.password_hash)
    ):
        if user is not None:
            await write_audit(
                db,
                user_id=user.id,
                action="auth.login_failed",
                ip_address=ip,
                error="invalid credentials or not admin",
            )
            await db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Неверный email/пароль или нет прав администратора",
        )

    tokens = await _issue_tokens(user=user, request=request, db=db, settings=settings)
    await write_audit(
        db,
        user_id=user.id,
        action="auth.login",
        ip_address=ip,
    )
    await db.commit()
    return _token_response(tokens, request=request, settings=settings)


@router.post("/refresh", response_model=TokenPair)
async def refresh(
    body: RefreshRequest,
    request: Request,
    db: Annotated[AsyncSession, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> JSONResponse:
    """Rotate admin tokens using a valid refresh token (body or cookie)."""
    refresh_token = read_refresh_token(request, body_token=body.refresh_token)
    if not refresh_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Недействительный refresh-токен",
        )

    try:
        payload = decode_token(refresh_token, settings)
    except JWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Недействительный refresh-токен",
        ) from exc

    if payload.get("type") != "refresh":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Ожидался refresh-токен",
        )

    try:
        user_id = int(payload["sub"])
        sid = int(payload["sid"])
    except (KeyError, TypeError, ValueError) as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Недействительный refresh-токен",
        ) from exc

    session = await db.get(AdminSession, sid)
    if (
        session is None
        or not session.is_active
        or session.user_id != user_id
        or session.refresh_token != refresh_token
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Сессия недействительна",
        )

    user = await db.get(User, user_id)
    if user is None or not user.is_active or not user.is_platform_admin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Нет доступа к админ-панели",
        )

    session.is_active = False
    tokens = await _issue_tokens(user=user, request=request, db=db, settings=settings)
    await db.commit()
    return _token_response(tokens, request=request, settings=settings)


@router.get("/me", response_model=MeResponse)
async def me(
    admin: Annotated[User, Depends(get_current_admin)],
) -> MeResponse:
    """Return the current admin profile."""
    return MeResponse(
        id=admin.id,
        email=admin.email,
        login=admin.login,
        name=admin.name,
        surname=admin.surname,
        is_platform_admin=admin.is_platform_admin,
    )


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
async def logout(
    body: LogoutRequest,
    request: Request,
    response: Response,
    db: Annotated[AsyncSession, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
    admin: Annotated[User, Depends(get_current_admin)],
) -> Response:
    """Deactivate the current admin session."""
    refresh_token = read_refresh_token(request, body_token=body.refresh_token)
    if refresh_token:
        result = await db.execute(
            select(AdminSession).where(
                AdminSession.refresh_token == refresh_token,
                AdminSession.user_id == admin.id,
            ),
        )
        session = result.scalar_one_or_none()
        if session is not None:
            session.is_active = False
    else:
        result = await db.execute(
            select(AdminSession).where(
                AdminSession.user_id == admin.id,
                AdminSession.is_active.is_(True),
            ),
        )
        for session in result.scalars().all():
            session.is_active = False

    await write_audit(
        db,
        user_id=admin.id,
        action="auth.logout",
        ip_address=request.client.host if request.client else None,
    )
    await db.commit()
    clear_refresh_cookie(
        response,
        request=request,
        environment=settings.environment,
    )
    response.status_code = status.HTTP_204_NO_CONTENT
    return response
