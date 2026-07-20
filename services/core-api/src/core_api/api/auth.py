"""Auth HTTP routes."""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, status
from jose import JWTError
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from core_api.auth.account_login import generate_account_login
from core_api.auth.deps import get_current_user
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
from core_api.db import get_db
from core_api.models import RegistrationChallenge, RevokedAccessJti, User, UserSession
from core_api.schemas import (
    LoginRequest,
    LogoutRequest,
    MeResponse,
    RefreshRequest,
    RegisterResendRequest,
    RegisterStartRequest,
    RegisterStartResponse,
    RegisterVerifyRequest,
    TokenPair,
)
from core_api.settings import Settings, get_settings

router = APIRouter(tags=["auth"])


def _issue_session_tokens(
    *,
    user: User,
    request: Request,
    db: AsyncSession,
    settings: Settings,
) -> TokenPair:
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
    return TokenPair(access_token=access, refresh_token=refresh)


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
        detail="Could not allocate account login",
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

    await db.commit()
    log_otp_delivery(email=email, code=code)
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
    await db.commit()
    log_otp_delivery(email=email, code=code)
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
) -> TokenPair:
    """Verify OTP, create user with immutable login, and issue tokens."""
    email = str(body.email).lower()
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
    await db.delete(challenge)

    tokens = _issue_session_tokens(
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
            detail="Could not create account",
        ) from exc
    return tokens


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
    if (
        user is None
        or not user.password_hash
        or not verify_password(body.password, user.password_hash)
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )
    if not user.is_active or user.status != "active":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User is not active",
        )

    tokens = _issue_session_tokens(
        user=user,
        request=request,
        db=db,
        settings=settings,
    )
    await db.commit()
    return tokens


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
