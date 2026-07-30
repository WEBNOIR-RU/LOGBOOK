"""Auth HTTP routes."""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from fastapi.responses import JSONResponse
from fastapi.security import HTTPAuthorizationCredentials
from jose import JWTError
from logbook_common.rate_limit import RateLimitExceeded, enforce_rate_limit
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from core_api.auth.account_login import generate_account_login
from core_api.auth.cookies import (
    REFRESH_COOKIE_WEB,
    clear_refresh_cookie,
    read_refresh_token,
    set_refresh_cookie,
)
from core_api.auth.deps import bearer_scheme, get_current_user
from core_api.auth.display_name import pick_random_display_name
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
from core_api.auth.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    hash_password,
    verify_password,
)
from core_api.auth.sessions import (
    deactivate_session,
    deactivate_user_sessions,
    format_device_label,
    session_id_from_payload,
)
from core_api.broker import enqueue_send_otp
from core_api.db import get_db
from core_api.models import RegistrationChallenge, RevokedAccessJti, User, UserSession
from core_api.realtime import (
    get_redis_for_rate_limit,
    publish_other_sessions_revoked,
    publish_session_revoked,
)
from core_api.schemas import (
    LoginRequest,
    LogoutRequest,
    MeResponse,
    RefreshRequest,
    RegisterResendRequest,
    RegisterStartRequest,
    RegisterStartResponse,
    RegisterVerifyRequest,
    SessionItem,
    TokenPair,
    UsageResponse,
)
from core_api.services.user_provisioning import provision_personal_org
from core_api.settings import Settings, get_settings

router = APIRouter(tags=["auth"])


def _token_response(
    tokens: TokenPair,
    *,
    request: Request,
    settings: Settings,
) -> JSONResponse:
    """Return tokens as JSON and set HttpOnly refresh cookie for browsers."""
    payload = tokens.model_dump()
    response = JSONResponse(content=payload)
    set_refresh_cookie(
        response,
        request=request,
        token=tokens.refresh_token,
        max_age_seconds=settings.jwt_refresh_ttl_days * 24 * 60 * 60,
        environment=settings.environment,
        cookie_name=REFRESH_COOKIE_WEB,
    )
    return response


async def _rate_limit_auth(request: Request, settings: Settings, *, email: str) -> None:
    """Throttle login/register by IP and email."""
    client = request.client.host if request.client else "unknown"
    redis = await get_redis_for_rate_limit()
    try:
        await enforce_rate_limit(
            key=f"auth:ip:{client}",
            limit=settings.auth_login_rate_limit,
            window_seconds=settings.auth_login_rate_window_seconds,
            redis=redis,
        )
        await enforce_rate_limit(
            key=f"auth:email:{email.lower()}",
            limit=max(5, settings.auth_login_rate_limit // 2),
            window_seconds=settings.auth_login_rate_window_seconds,
            redis=redis,
            detail="Слишком много попыток для этого email. Подождите.",
        )
    except RateLimitExceeded as exc:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=exc.detail,
        ) from exc


async def _issue_session_tokens(
    *,
    user: User,
    request: Request,
    db: AsyncSession,
    settings: Settings,
) -> TokenPair:
    now = datetime.now(UTC).replace(tzinfo=None)
    client = request.client.host if request.client else None
    session = UserSession(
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

    access, _ = create_access_token(
        user_id=user.id,
        session_id=session.id,
        settings=settings,
    )
    refresh, _ = create_refresh_token(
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


def _dev_code_payload(code: str, settings: Settings) -> str | None:
    if settings.environment.lower() in {"production", "prod"}:
        return None
    return code


async def _allocate_unique_login(db: AsyncSession) -> str:
    for _ in range(12):
        candidate = generate_account_login()
        existing = await db.execute(select(User.id).where(User.login == candidate))
        if existing.scalar_one_or_none() is None:
            return candidate
    raise HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail="Не удалось создать логин аккаунта",
    )


@router.post("/auth/register", response_model=RegisterStartResponse)
async def register_start(
    body: RegisterStartRequest,
    db: Annotated[AsyncSession, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> RegisterStartResponse:
    """Start registration: hash password, issue 15-minute email OTP."""
    email = str(body.email).lower()
    existing = await db.execute(select(User.id).where(User.email == email))
    if existing.scalar_one_or_none() is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Email уже зарегистрирован",
        )

    now = datetime.now(UTC)
    code = generate_otp_code()
    code_hash = hash_otp_code(code, secret=settings.jwt_secret)
    password_hash = hash_password(body.password)
    expires_at = otp_expires_at(now=now)

    result = await db.execute(
        select(RegistrationChallenge).where(RegistrationChallenge.email == email)
    )
    challenge = result.scalar_one_or_none()
    if challenge is None:
        challenge = RegistrationChallenge(
            email=email,
            code_hash=code_hash,
            password_hash=password_hash,
            marketing_opt_in=False,
            expires_at=expires_at,
            verify_attempts=0,
            last_sent_at=now,
        )
        db.add(challenge)
    else:
        if not is_resend_allowed(challenge.last_sent_at, now=now):
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Подождите, прежде чем запросить новый код",
            )
        challenge.code_hash = code_hash
        challenge.password_hash = password_hash
        challenge.expires_at = expires_at
        challenge.verify_attempts = 0
        challenge.last_sent_at = now

    log_otp_delivery(email=email, code=code)
    await enqueue_send_otp(
        db,
        email=email,
        code=code,
        purpose="registration",
        expires_minutes=int(OTP_TTL.total_seconds() // 60),
    )
    await db.commit()
    return RegisterStartResponse(
        email=email,
        expires_in_seconds=int(OTP_TTL.total_seconds()),
        message="Код подтверждения отправлен",
        dev_code=_dev_code_payload(code, settings),
    )


@router.post("/auth/register/resend", response_model=RegisterStartResponse)
async def register_resend(
    body: RegisterResendRequest,
    db: Annotated[AsyncSession, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> RegisterStartResponse:
    """Resend OTP for an open registration challenge."""
    email = str(body.email).lower()
    result = await db.execute(
        select(RegistrationChallenge).where(RegistrationChallenge.email == email)
    )
    challenge = result.scalar_one_or_none()
    if challenge is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Заявка на регистрацию не найдена",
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
    log_otp_delivery(email=email, code=code)
    await enqueue_send_otp(
        db,
        email=email,
        code=code,
        purpose="registration",
        expires_minutes=int(OTP_TTL.total_seconds() // 60),
    )
    await db.commit()
    return RegisterStartResponse(
        email=email,
        expires_in_seconds=int(OTP_TTL.total_seconds()),
        message="Код подтверждения отправлен",
        dev_code=_dev_code_payload(code, settings),
    )


@router.post("/auth/register/verify", response_model=TokenPair)
async def register_verify(
    body: RegisterVerifyRequest,
    request: Request,
    db: Annotated[AsyncSession, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> JSONResponse:
    """Verify OTP, create user with immutable login, and issue tokens."""
    email = str(body.email).lower()
    await _rate_limit_auth(request, settings, email=email)
    code = body.code.strip()

    result = await db.execute(
        select(RegistrationChallenge).where(RegistrationChallenge.email == email)
    )
    challenge = result.scalar_one_or_none()
    if challenge is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Заявка на регистрацию не найдена",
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

    existing = await db.execute(select(User.id).where(User.email == email))
    if existing.scalar_one_or_none() is not None:
        await db.delete(challenge)
        await db.commit()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Email уже зарегистрирован",
        )

    login = await _allocate_unique_login(db)
    given_name, surname = pick_random_display_name()
    user = User(
        login=login,
        email=email,
        name=given_name,
        surname=surname,
        status="active",
        password_hash=challenge.password_hash,
        avatar_url="",
        is_active=True,
        plan_id=1,
        marketing_opt_in=challenge.marketing_opt_in,
        terms_accepted_at=now,
    )
    db.add(user)
    await db.flush()
    await provision_personal_org(db, user)
    await db.delete(challenge)

    tokens = await _issue_session_tokens(
        user=user,
        request=request,
        db=db,
        settings=settings,
    )
    try:
        await db.commit()
    except IntegrityError as exc:
        await db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Не удалось создать аккаунт",
        ) from exc
    return _token_response(tokens, request=request, settings=settings)


@router.post("/auth/login", response_model=TokenPair)
async def login(
    body: LoginRequest,
    request: Request,
    db: Annotated[AsyncSession, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> JSONResponse:
    """Authenticate with email/password and issue JWT pair."""
    email = body.email.lower()
    await _rate_limit_auth(request, settings, email=email)
    result = await db.execute(select(User).where(User.email == email))
    user = result.scalar_one_or_none()
    if (
        user is None
        or not user.password_hash
        or not verify_password(body.password, user.password_hash)
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Неверный email или пароль",
        )
    if not user.is_active or user.status != "active":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Пользователь неактивен",
        )

    tokens = await _issue_session_tokens(
        user=user,
        request=request,
        db=db,
        settings=settings,
    )
    await db.commit()
    return _token_response(tokens, request=request, settings=settings)


@router.post("/auth/refresh", response_model=TokenPair)
async def refresh(
    body: RefreshRequest,
    request: Request,
    db: Annotated[AsyncSession, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> JSONResponse:
    """Rotate tokens using a valid refresh token (body or HttpOnly cookie)."""
    refresh_token = read_refresh_token(
        request,
        body_token=body.refresh_token,
        cookie_name=REFRESH_COOKIE_WEB,
    )
    if not refresh_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Недействительный refresh token",
        )

    try:
        payload = decode_token(refresh_token, settings)
    except JWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Недействительный refresh token",
        ) from exc

    if payload.get("type") != "refresh":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Неверный тип токена",
        )

    try:
        user_id = int(payload["sub"])
    except (KeyError, TypeError, ValueError) as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Некорректный идентификатор пользователя",
        ) from exc

    token_session_id = session_id_from_payload(payload)

    result = await db.execute(
        select(UserSession).where(
            UserSession.refresh_token == refresh_token,
            UserSession.is_active.is_(True),
        )
    )
    session = result.scalar_one_or_none()
    if session is None:
        if token_session_id is not None:
            reuse_candidate = await db.get(UserSession, token_session_id)
            if (
                reuse_candidate is not None
                and reuse_candidate.user_id == user_id
                and reuse_candidate.refresh_token != refresh_token
            ):
                await deactivate_user_sessions(db, user_id=user_id)
                await db.commit()
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Сессия отозвана из соображений безопасности",
                )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Сессия не найдена",
        )

    if session.user_id != user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Сессия не найдена",
        )

    access, _ = create_access_token(
        user_id=user_id,
        session_id=session.id,
        settings=settings,
    )
    new_refresh, _ = create_refresh_token(
        user_id=user_id,
        session_id=session.id,
        settings=settings,
    )
    session.refresh_token = new_refresh
    session.last_active = datetime.now(UTC).replace(tzinfo=None)
    session.device_info = request.headers.get("user-agent") or session.device_info
    client = request.client.host if request.client else None
    if client:
        session.ip_address = client
    await db.commit()
    tokens = TokenPair(
        access_token=access,
        refresh_token=new_refresh,
        session_id=session.id,
    )
    return _token_response(tokens, request=request, settings=settings)


@router.post("/auth/logout", status_code=status.HTTP_204_NO_CONTENT)
async def logout(
    body: LogoutRequest,
    request: Request,
    response: Response,
    db: Annotated[AsyncSession, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> Response:
    """Invalidate refresh session and optionally revoke access JTI."""
    refresh_token = read_refresh_token(
        request,
        body_token=body.refresh_token,
        cookie_name=REFRESH_COOKIE_WEB,
    )
    if refresh_token:
        result = await db.execute(
            select(UserSession).where(UserSession.refresh_token == refresh_token)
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
    clear_refresh_cookie(
        response,
        request=request,
        environment=settings.environment,
        cookie_name=REFRESH_COOKIE_WEB,
    )
    response.status_code = status.HTTP_204_NO_CONTENT
    return response


@router.get("/me", response_model=MeResponse)
async def me(user: Annotated[User, Depends(get_current_user)]) -> User:
    """Return the current authenticated user."""
    return user


@router.get("/me/usage", response_model=UsageResponse)
async def me_usage(
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> UsageResponse:
    """Return audio-hour and document usage against the user's plan limits."""
    from core_api.services.billing_alerts import maybe_notify_plan_expiring
    from core_api.services.plan_limits import get_usage_snapshot, usage_snapshot_dict

    snapshot = await get_usage_snapshot(db, user=user)
    await maybe_notify_plan_expiring(db, user=user, snapshot=snapshot)
    return UsageResponse.model_validate(usage_snapshot_dict(snapshot))


@router.get("/me/sessions", response_model=list[SessionItem])
async def list_my_sessions(
    user: Annotated[User, Depends(get_current_user)],
    credentials: Annotated[
        HTTPAuthorizationCredentials | None,
        Depends(bearer_scheme),
    ],
    db: Annotated[AsyncSession, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> list[SessionItem]:
    """List active device sessions for the current user."""
    current_session_id: int | None = None
    if credentials is not None and credentials.scheme.lower() == "bearer":
        try:
            payload = decode_token(credentials.credentials, settings)
            current_session_id = session_id_from_payload(payload)
        except JWTError:
            current_session_id = None

    result = await db.execute(
        select(UserSession)
        .where(
            UserSession.user_id == user.id,
            UserSession.is_active.is_(True),
        )
        .order_by(UserSession.last_active.desc())
    )
    sessions = result.scalars().all()
    return [
        SessionItem(
            id=row.id,
            device_label=format_device_label(row.device_info),
            ip_address=row.ip_address,
            created_at=row.created_at,
            last_active=row.last_active,
            is_current=row.id == current_session_id,
        )
        for row in sessions
    ]


@router.delete("/me/sessions/{session_id}", status_code=status.HTTP_204_NO_CONTENT)
async def revoke_my_session(
    session_id: int,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> None:
    """Revoke a single device session."""
    session = await deactivate_session(
        db,
        user_id=user.id,
        session_id=session_id,
    )
    if session is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Сессия не найдена",
        )
    await db.commit()
    await publish_session_revoked(user.id, session_id=session_id)


@router.post("/me/sessions/revoke-others", status_code=status.HTTP_204_NO_CONTENT)
async def revoke_other_sessions(
    user: Annotated[User, Depends(get_current_user)],
    credentials: Annotated[
        HTTPAuthorizationCredentials | None,
        Depends(bearer_scheme),
    ],
    db: Annotated[AsyncSession, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> None:
    """Revoke all sessions except the current one."""
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Не удалось определить текущую сессию",
        )
    try:
        payload = decode_token(credentials.credentials, settings)
    except JWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Не удалось определить текущую сессию",
        ) from exc

    current_session_id = session_id_from_payload(payload)
    if current_session_id is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Перезайдите в аккаунт, чтобы управлять сессиями",
        )

    await deactivate_user_sessions(
        db,
        user_id=user.id,
        except_session_id=current_session_id,
    )
    await db.commit()
    await publish_other_sessions_revoked(
        user.id,
        keep_session_id=current_session_id,
    )
