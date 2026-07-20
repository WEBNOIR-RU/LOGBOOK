"""Company invite routes."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from core_api.api.notifications import (
    count_company_pending_invites,
    create_company_invite_notification,
)
from core_api.auth.deps import get_current_user
from core_api.db import get_db
from core_api.folder_access import ROLE_OWNER
from core_api.models import Company, CompanyMember, User
from core_api.schemas import InviteCreate, InviteOut, PendingInviteCountOut

router = APIRouter(tags=["companies"])


async def _require_company_manager(
    db: AsyncSession,
    *,
    company_id: int,
    user_id: int,
) -> Company:
    """Return company if user is owner or owner-role member."""
    company = await db.get(Company, company_id)
    if company is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found")
    if company.owner_id == user_id:
        return company

    result = await db.execute(
        select(CompanyMember).where(
            CompanyMember.company_id == company_id,
            CompanyMember.user_id == user_id,
            CompanyMember.role_id == ROLE_OWNER,
        )
    )
    if result.scalar_one_or_none() is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only company owners can manage invites",
        )
    return company


@router.post(
    "/companies/{company_id}/invites",
    response_model=InviteOut,
    status_code=status.HTTP_201_CREATED,
)
async def invite_company_member(
    company_id: int,
    payload: InviteCreate,
    request: Request,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> InviteOut:
    """Create a pending company invite. Membership after accept."""
    company = await _require_company_manager(db, company_id=company_id, user_id=user.id)

    if payload.user_id == user.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot invite yourself",
        )

    target = await db.get(User, payload.user_id)
    if target is None or not target.is_active:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found",
        )

    invite, _notification = await create_company_invite_notification(
        db,
        request=request,
        company=company,
        inviter=user,
        invitee=target,
    )
    return InviteOut(
        id=invite.id,
        kind="company",
        status="pending",
        folder_id=None,
        company_id=invite.company_id,
        inviter_id=invite.inviter_id,
        invitee_id=invite.invitee_id,
        created_at=invite.created_at,
    )


@router.get(
    "/companies/{company_id}/invites/pending-count",
    response_model=PendingInviteCountOut,
)
async def company_pending_invite_count(
    company_id: int,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> PendingInviteCountOut:
    """Outgoing pending invite count (company managers only)."""
    await _require_company_manager(db, company_id=company_id, user_id=user.id)
    count = await count_company_pending_invites(db, company_id=company_id)
    return PendingInviteCountOut(count=count)
