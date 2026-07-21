"""VK ID OAuth routes: start, callback, ticket exchange, identities."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import Annotated, Literal
from urllib.parse import urlencode

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from fastapi.responses import RedirectResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import JWTError
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from core_api.api.auth import _allocate_unique_login, _issue_session_tokens
from core_api.auth.deps import get_current_user
from core_api.auth.display_name import pick_random_display_name
from core_api.auth.security import decode_token
from core_api.auth.vk_id import (
    OAUTH_STATE_TTL_SECONDS,
    OAUTH_TICKET_TTL_SECONDS,
    PROVIDER_VK,
    VkIdError,
    VkUserInfo,
    build_authorize_url,
    exchange_authorization_code,
    fetch_user_info,
    generate_code_verifier,
    generate_login_ticket,
    generate_oauth_state,
    placeholder_email,
)
from core_api.db import get_db
from core_api.models import (
    OAuthLoginTicket,
    OAuthState,
    RevokedAccessJti,
    User,
    UserIdentity,
)
from core_api.schemas import (
    IdentityOut,
    TokenPair,
    VkExchangeRequest,
    VkStartRequest,
    VkStartResponse,
)
from core_api.services.user_provisioning import provision_personal_org
from core_api.settings import Settings, get_settings

router = APIRouter(tags=["auth-vk"])
_optional_bearer = HTTPBearer(auto_error=False)

VkMode = Literal["login", "register", "link"]


def _require_vk_configured(settings: Settings) -> None:
    if not settings.vk_client_id or not settings.vk_redirect_uri:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="VK ID не настроен",
        )


def _frontend_redirect(
    settings: Settings,
    *,
    ticket: str | None = None,
    error: str | None = None,
) -> RedirectResponse:
    params: dict[str, str] = {}
    if ticket:
        params["ticket"] = ticket
    if error:
        params["error"] = error
    query = f"?{urlencode(params)}" if params else ""
    return RedirectResponse(
        url=f"{settings.vk_frontend_complete_url}{query}",
        status_code=status.HTTP_302_FOUND,
    )


def _display_names_from_vk(info: VkUserInfo) -> tuple[str, str]:
    given, city = pick_random_display_name()
    name = info.first_name or given
    surname = info.last_name if info.last_name and len(info.last_name) > 1 else city
    return name, surname


async def _create_oauth_user(db: AsyncSession, *, info: VkUserInfo) -> User:
    login = await _allocate_unique_login(db)
    name, surname = _display_names_from_vk(info)
    email = info.email or placeholder_email(info.provider_user_id)
    now = datetime.now(UTC)
    user = User(
        login=login,
        email=email,
        name=name,
        surname=surname,
        status="active",
        password_hash=None,
        avatar_url=info.avatar or "",
        is_active=True,
        plan_id=1,
        marketing_opt_in=False,
        terms_accepted_at=now,
    )
    db.add(user)
    await db.flush()
    await provision_personal_org(db, user)
    return user


async def _attach_identity(
    db: AsyncSession,
    *,
    user: User,
    info: VkUserInfo,
) -> UserIdentity:
    identity = UserIdentity(
        user_id=user.id,
        provider=PROVIDER_VK,
        provider_user_id=info.provider_user_id,
        email=info.email,
    )
    db.add(identity)
    await db.flush()
    return identity


async def _resolve_user_for_login(db: AsyncSession, *, info: VkUserInfo) -> User:
    existing_identity = await db.execute(
        select(UserIdentity).where(
            UserIdentity.provider == PROVIDER_VK,
            UserIdentity.provider_user_id == info.provider_user_id,
        )
    )
    identity = existing_identity.scalar_one_or_none()
    if identity is not None:
        user_result = await db.execute(select(User).where(User.id == identity.user_id))
        user = user_result.scalar_one_or_none()
        if user is None:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Связь VK найдена, но пользователь отсутствует",
            )
        if info.email and identity.email != info.email:
            identity.email = info.email
        return user

    if info.email:
        by_email = await db.execute(select(User).where(User.email == info.email))
        email_user = by_email.scalar_one_or_none()
        if email_user is not None:
            await _attach_identity(db, user=email_user, info=info)
            return email_user

    user = await _create_oauth_user(db, info=info)
    await _attach_identity(db, user=user, info=info)
    return user


async def _link_identity_to_user(
    db: AsyncSession,
    *,
    user: User,
    info: VkUserInfo,
) -> None:
    existing = await db.execute(
        select(UserIdentity).where(
            UserIdentity.provider == PROVIDER_VK,
            UserIdentity.provider_user_id == info.provider_user_id,
        )
    )
    identity = existing.scalar_one_or_none()
    if identity is not None:
        if identity.user_id != user.id:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Этот VK уже привязан к другому аккаунту",
            )
        if info.email and identity.email != info.email:
            identity.email = info.email
        return

    own_vk = await db.execute(
        select(UserIdentity).where(
            UserIdentity.user_id == user.id,
            UserIdentity.provider == PROVIDER_VK,
        )
    )
    if own_vk.scalar_one_or_none() is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="VK уже привязан к этому аккаунту",
        )

    await _attach_identity(db, user=user, info=info)


async def _issue_ticket(db: AsyncSession, *, user_id: int) -> str:
    ticket = generate_login_ticket()
    db.add(
        OAuthLoginTicket(
            ticket=ticket,
            user_id=user_id,
            expires_at=datetime.now(UTC) + timedelta(seconds=OAUTH_TICKET_TTL_SECONDS),
        )
    )
    return ticket


async def get_optional_user(
    credentials: Annotated[
        HTTPAuthorizationCredentials | None,
        Depends(_optional_bearer),
    ],
    db: Annotated[AsyncSession, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> User | None:
    """Return the current user when a valid Bearer token is present."""
    if credentials is None or credentials.scheme.lower() != "bearer":
        return None
    try:
        payload = decode_token(credentials.credentials, settings)
    except JWTError:
        return None
    if payload.get("type") != "access":
        return None
    jti = payload.get("jti")
    if isinstance(jti, str):
        revoked = await db.get(RevokedAccessJti, jti)
        if revoked is not None:
            return None
    sub = payload.get("sub")
    try:
        user_id = int(sub)  # type: ignore[arg-type]
    except (TypeError, ValueError):
        return None
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if user is None or not user.is_active:
        return None
    return user


@router.post("/auth/vk/start", response_model=VkStartResponse)
async def vk_start(
    body: VkStartRequest,
    db: Annotated[AsyncSession, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
    optional_user: Annotated[User | None, Depends(get_optional_user)],
) -> VkStartResponse:
    """Start VK ID OAuth: persist PKCE state and return authorize URL."""
    _require_vk_configured(settings)
    mode: VkMode = body.mode
    link_user_id: int | None = None
    if mode == "link":
        if optional_user is None:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Требуется вход для привязки VK",
            )
        link_user_id = optional_user.id

    state = generate_oauth_state()
    code_verifier = generate_code_verifier()
    db.add(
        OAuthState(
            state=state,
            code_verifier=code_verifier,
            mode=mode,
            user_id=link_user_id,
            expires_at=datetime.now(UTC) + timedelta(seconds=OAUTH_STATE_TTL_SECONDS),
        )
    )
    await db.commit()
    try:
        authorize_url = build_authorize_url(
            settings=settings,
            state=state,
            code_verifier=code_verifier,
        )
    except VkIdError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc
    return VkStartResponse(authorize_url=authorize_url)


@router.get("/auth/vk/callback")
async def vk_callback(
    db: Annotated[AsyncSession, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
    code: Annotated[str | None, Query()] = None,
    state: Annotated[str | None, Query()] = None,
    device_id: Annotated[str | None, Query()] = None,
    error: Annotated[str | None, Query()] = None,
    error_description: Annotated[str | None, Query()] = None,
) -> RedirectResponse:
    """VK redirect target: exchange code, resolve user, issue one-time ticket."""
    _require_vk_configured(settings)
    if error:
        detail = error_description or error
        return _frontend_redirect(settings, error=detail)

    if not code or not state or not device_id:
        return _frontend_redirect(settings, error="missing_oauth_params")

    oauth_state = await db.get(OAuthState, state)
    if oauth_state is None:
        return _frontend_redirect(settings, error="invalid_state")

    expires = oauth_state.expires_at
    if expires.tzinfo is None:
        expires = expires.replace(tzinfo=UTC)
    if expires < datetime.now(UTC):
        await db.delete(oauth_state)
        await db.commit()
        return _frontend_redirect(settings, error="state_expired")

    code_verifier = oauth_state.code_verifier
    mode = oauth_state.mode
    link_user_id = oauth_state.user_id
    oauth_state.device_id = device_id
    await db.delete(oauth_state)
    await db.flush()

    try:
        token_payload = await exchange_authorization_code(
            settings=settings,
            code=code,
            code_verifier=code_verifier,
            device_id=device_id,
        )
        access_token = str(token_payload["access_token"])
        info = await fetch_user_info(settings=settings, access_token=access_token)
    except VkIdError:
        await db.commit()
        return _frontend_redirect(settings, error="vk_exchange_failed")

    try:
        if mode == "link":
            if link_user_id is None:
                await db.commit()
                return _frontend_redirect(settings, error="link_requires_user")
            user_result = await db.execute(select(User).where(User.id == link_user_id))
            link_user = user_result.scalar_one_or_none()
            if link_user is None:
                await db.commit()
                return _frontend_redirect(settings, error="user_not_found")
            await _link_identity_to_user(db, user=link_user, info=info)
            user = link_user
        else:
            user = await _resolve_user_for_login(db, info=info)

        if not user.is_active or user.status != "active":
            await db.commit()
            return _frontend_redirect(settings, error="user_inactive")

        ticket = await _issue_ticket(db, user_id=user.id)
        await db.commit()
    except HTTPException as exc:
        await db.rollback()
        detail = exc.detail if isinstance(exc.detail, str) else "link_conflict"
        return _frontend_redirect(settings, error=detail)
    except IntegrityError:
        await db.rollback()
        return _frontend_redirect(settings, error="identity_conflict")

    return _frontend_redirect(settings, ticket=ticket)


@router.post("/auth/vk/exchange", response_model=TokenPair)
async def vk_exchange(
    body: VkExchangeRequest,
    request: Request,
    db: Annotated[AsyncSession, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> TokenPair:
    """Exchange a one-time OAuth ticket for a local JWT pair."""
    row = await db.get(OAuthLoginTicket, body.ticket)
    if row is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Недействительный или использованный ticket",
        )
    expires = row.expires_at
    if expires.tzinfo is None:
        expires = expires.replace(tzinfo=UTC)
    if expires < datetime.now(UTC):
        await db.delete(row)
        await db.commit()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Срок действия ticket истёк",
        )

    user_result = await db.execute(select(User).where(User.id == row.user_id))
    user = user_result.scalar_one_or_none()
    await db.delete(row)
    if user is None or not user.is_active or user.status != "active":
        await db.commit()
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
    return tokens


@router.get("/me/identities", response_model=list[IdentityOut])
async def list_identities(
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> list[UserIdentity]:
    """List external identities linked to the current user."""
    result = await db.execute(
        select(UserIdentity)
        .where(UserIdentity.user_id == user.id)
        .order_by(UserIdentity.created_at.asc())
    )
    return list(result.scalars().all())


@router.delete("/me/identities/vk", status_code=status.HTTP_204_NO_CONTENT)
async def unlink_vk(
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> None:
    """Unlink VK identity; blocked when it is the only sign-in method."""
    result = await db.execute(
        select(UserIdentity).where(
            UserIdentity.user_id == user.id,
            UserIdentity.provider == PROVIDER_VK,
        )
    )
    identity = result.scalar_one_or_none()
    if identity is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="VK не привязан",
        )

    has_password = bool(user.password_hash)
    other_count = await db.execute(
        select(func.count())
        .select_from(UserIdentity)
        .where(
            UserIdentity.user_id == user.id,
            UserIdentity.provider != PROVIDER_VK,
        )
    )
    others = int(other_count.scalar_one())
    if not has_password and others == 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Нельзя отвязать единственный способ входа",
        )

    await db.delete(identity)
    await db.commit()
