"""User management routes for platform admins."""

from __future__ import annotations

import json
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import func, or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from admin_api.audit import write_audit
from admin_api.db import get_db
from admin_api.deps import get_current_admin
from admin_api.models import Plan, User, UserSession
from admin_api.schemas import UserListItem, UserListResponse, UserPatchRequest

router = APIRouter(prefix="/users", tags=["users"])


def _to_item(user: User, plan: Plan | None) -> UserListItem:
    return UserListItem(
        id=user.id,
        login=user.login,
        email=user.email,
        name=user.name,
        surname=user.surname,
        is_active=user.is_active,
        is_platform_admin=user.is_platform_admin,
        plan_id=user.plan_id,
        plan_slug=plan.slug if plan else None,
        plan_title=plan.title if plan else None,
        status=user.status,
        avatar_url=user.avatar_url,
    )


@router.get("", response_model=UserListResponse)
async def list_users(
    db: Annotated[AsyncSession, Depends(get_db)],
    _admin: Annotated[User, Depends(get_current_admin)],
    q: Annotated[str | None, Query(max_length=200)] = None,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 25,
    is_active: Annotated[bool | None, Query()] = None,
    is_platform_admin: Annotated[bool | None, Query()] = None,
) -> UserListResponse:
    """List and search users with pagination."""
    filters: list[Any] = []
    if q:
        like = f"%{q.strip()}%"
        filters.append(
            or_(
                User.email.ilike(like),
                User.login.ilike(like),
                User.name.ilike(like),
                User.surname.ilike(like),
            ),
        )
    if is_active is not None:
        filters.append(User.is_active.is_(is_active))
    if is_platform_admin is not None:
        filters.append(User.is_platform_admin.is_(is_platform_admin))

    count_stmt = select(func.count()).select_from(User)
    if filters:
        count_stmt = count_stmt.where(*filters)
    total = int((await db.execute(count_stmt)).scalar_one())

    stmt = (
        select(User, Plan)
        .outerjoin(Plan, Plan.id == User.plan_id)
        .order_by(User.id.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    )
    if filters:
        stmt = stmt.where(*filters)

    rows = (await db.execute(stmt)).all()
    items = [_to_item(user, plan) for user, plan in rows]
    return UserListResponse(items=items, total=total, page=page, page_size=page_size)


@router.get("/{user_id}", response_model=UserListItem)
async def get_user(
    user_id: int,
    db: Annotated[AsyncSession, Depends(get_db)],
    _admin: Annotated[User, Depends(get_current_admin)],
) -> UserListItem:
    """Get a single user by id."""
    result = await db.execute(
        select(User, Plan)
        .outerjoin(Plan, Plan.id == User.plan_id)
        .where(User.id == user_id),
    )
    row = result.one_or_none()
    if row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Пользователь не найден"
        )
    user, plan = row
    return _to_item(user, plan)


@router.patch("/{user_id}", response_model=UserListItem)
async def patch_user(
    user_id: int,
    body: UserPatchRequest,
    request: Request,
    db: Annotated[AsyncSession, Depends(get_db)],
    admin: Annotated[User, Depends(get_current_admin)],
) -> UserListItem:
    """Update user fields (active, plan, admin flag, names)."""
    user = await db.get(User, user_id)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Пользователь не найден"
        )

    changes: dict[str, Any] = {}
    if body.name is not None:
        user.name = body.name
        changes["name"] = body.name
    if body.surname is not None:
        user.surname = body.surname
        changes["surname"] = body.surname
    if body.is_active is not None:
        user.is_active = body.is_active
        changes["is_active"] = body.is_active
    if body.is_platform_admin is not None:
        if user.id == admin.id and body.is_platform_admin is False:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Нельзя снять права администратора с себя",
            )
        user.is_platform_admin = body.is_platform_admin
        changes["is_platform_admin"] = body.is_platform_admin
    if body.plan_id is not None:
        plan = await db.get(Plan, body.plan_id)
        if plan is None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST, detail="План не найден"
            )
        user.plan_id = body.plan_id
        changes["plan_id"] = body.plan_id
    if body.status is not None:
        user.status = body.status
        changes["status"] = body.status

    await write_audit(
        db,
        user_id=admin.id,
        action="users.patch",
        params=json.dumps(
            {"target_user_id": user_id, "changes": changes}, ensure_ascii=False
        ),
        ip_address=request.client.host if request.client else None,
    )
    await db.commit()

    plan = await db.get(Plan, user.plan_id)
    return _to_item(user, plan)


@router.post("/{user_id}/revoke-sessions", status_code=status.HTTP_204_NO_CONTENT)
async def revoke_sessions(
    user_id: int,
    request: Request,
    db: Annotated[AsyncSession, Depends(get_db)],
    admin: Annotated[User, Depends(get_current_admin)],
) -> None:
    """Deactivate all app sessions for a user."""
    user = await db.get(User, user_id)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Пользователь не найден"
        )

    await db.execute(
        update(UserSession)
        .where(UserSession.user_id == user_id)
        .values(is_active=False),
    )
    await write_audit(
        db,
        user_id=admin.id,
        action="users.revoke_sessions",
        params=json.dumps({"target_user_id": user_id}),
        ip_address=request.client.host if request.client else None,
    )
    await db.commit()
