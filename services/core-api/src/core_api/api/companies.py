"""Company routes."""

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
from core_api.schemas import (
    CompanyCreate,
    CompanyMemberOut,
    CompanyMemberRoleUpdate,
    CompanyMeOut,
    CompanyUpdate,
    InviteCreate,
    InviteOut,
    PendingInviteCountOut,
)
from core_api.services.company_service import (
    ROLE_ADMIN,
    company_role_slug,
    count_company_members,
    create_team_company,
    get_user_team_membership,
    list_company_members,
    require_team_company_access,
    require_team_company_owner,
    serialize_member,
)
from core_api.services.user_provisioning import COMPANY_KIND_TEAM

router = APIRouter(tags=["companies"])


async def _require_company_manager(
    db: AsyncSession,
    *,
    company_id: int,
    user_id: int,
) -> Company:
    """Return team company if user is owner or owner-role member."""
    company, _membership = await require_team_company_access(
        db,
        company_id=company_id,
        user_id=user_id,
        manager_only=True,
    )
    return company


def _company_me_out(
    company: Company,
    membership: CompanyMember,
    *,
    workspace_id: int,
    member_count: int,
) -> CompanyMeOut:
    my_role = company_role_slug(membership.role_id)
    return CompanyMeOut(
        id=company.id,
        name=company.name,
        description=company.description,
        logo_url=company.logo_url,
        owner_id=company.owner_id,
        workspace_id=workspace_id,
        member_count=member_count,
        my_role=my_role,
        can_manage=membership.role_id in {ROLE_OWNER, ROLE_ADMIN},
    )


@router.get("/companies/me", response_model=CompanyMeOut | None)
async def get_my_team_company(
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> CompanyMeOut | None:
    """Return the current user's team company, if any."""
    result = await get_user_team_membership(db, user.id)
    if result is None:
        return None
    company, membership, workspace = result
    member_count = await count_company_members(db, company.id)
    return _company_me_out(
        company,
        membership,
        workspace_id=workspace.id,
        member_count=member_count,
    )


@router.post(
    "/companies",
    response_model=CompanyMeOut,
    status_code=status.HTTP_201_CREATED,
)
async def create_company(
    payload: CompanyCreate,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> CompanyMeOut:
    """Create a team company (PROFI+ only)."""
    company, workspace = await create_team_company(
        db,
        user=user,
        name=payload.name,
        description=payload.description,
        logo_url=payload.logo_url,
    )
    await db.commit()
    await db.refresh(company)

    membership_result = await db.execute(
        select(CompanyMember).where(
            CompanyMember.company_id == company.id,
            CompanyMember.user_id == user.id,
        ),
    )
    membership = membership_result.scalar_one()
    return _company_me_out(
        company,
        membership,
        workspace_id=workspace.id,
        member_count=1,
    )


@router.patch("/companies/{company_id}", response_model=CompanyMeOut)
async def update_company(
    company_id: int,
    payload: CompanyUpdate,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> CompanyMeOut:
    """Update team company metadata (managers only)."""
    company, membership = await require_team_company_access(
        db,
        company_id=company_id,
        user_id=user.id,
        manager_only=True,
    )
    if payload.name is not None:
        company.name = payload.name.strip()
    if payload.description is not None:
        company.description = payload.description.strip() or None
    if payload.logo_url is not None:
        company.logo_url = payload.logo_url.strip() or None

    from core_api.models import Workspace

    ws_result = await db.execute(
        select(Workspace)
        .where(Workspace.company_id == company.id)
        .order_by(Workspace.id)
        .limit(1),
    )
    workspace = ws_result.scalar_one()
    member_count = await count_company_members(db, company.id)
    await db.commit()
    await db.refresh(company)
    return _company_me_out(
        company,
        membership,
        workspace_id=workspace.id,
        member_count=member_count,
    )


@router.get(
    "/companies/{company_id}/members",
    response_model=list[CompanyMemberOut],
)
async def list_members(
    company_id: int,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> list[CompanyMemberOut]:
    """List members of a team company."""
    await require_team_company_access(db, company_id=company_id, user_id=user.id)
    rows = await list_company_members(db, company_id)
    return [
        CompanyMemberOut(**serialize_member(member, member_user))
        for member, member_user in rows
    ]


@router.patch(
    "/companies/{company_id}/members/{target_user_id}",
    response_model=CompanyMemberOut,
)
async def update_member_role(
    company_id: int,
    target_user_id: int,
    payload: CompanyMemberRoleUpdate,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> CompanyMemberOut:
    """Change a member role (company owner only)."""
    company = await require_team_company_owner(
        db,
        company_id=company_id,
        user_id=user.id,
    )
    if target_user_id == company.owner_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot change owner role",
        )

    result = await db.execute(
        select(CompanyMember).where(
            CompanyMember.company_id == company_id,
            CompanyMember.user_id == target_user_id,
        ),
    )
    membership = result.scalar_one_or_none()
    if membership is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found")

    membership.role_id = ROLE_ADMIN if payload.role == "admin" else 2
    await db.commit()

    target = await db.get(User, target_user_id)
    assert target is not None
    return CompanyMemberOut(**serialize_member(membership, target))


@router.delete(
    "/companies/{company_id}/members/{target_user_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
async def remove_member(
    company_id: int,
    target_user_id: int,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> None:
    """Remove a member from a team company (owner only)."""
    company = await require_team_company_owner(
        db,
        company_id=company_id,
        user_id=user.id,
    )
    if target_user_id == user.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Owner cannot remove themselves",
        )
    if target_user_id == company.owner_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot remove company owner",
        )

    result = await db.execute(
        select(CompanyMember).where(
            CompanyMember.company_id == company_id,
            CompanyMember.user_id == target_user_id,
        ),
    )
    membership = result.scalar_one_or_none()
    if membership is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found")

    from core_api.models import Workspace, WorkspaceMember

    ws_result = await db.execute(
        select(Workspace.id).where(Workspace.company_id == company_id),
    )
    workspace_ids = list(ws_result.scalars().all())
    if workspace_ids:
        ws_members = await db.execute(
            select(WorkspaceMember).where(
                WorkspaceMember.workspace_id.in_(workspace_ids),
                WorkspaceMember.user_id == target_user_id,
            ),
        )
        for ws_member in ws_members.scalars().all():
            await db.delete(ws_member)

    await db.delete(membership)
    await db.commit()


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
    if company.kind != COMPANY_KIND_TEAM:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found")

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
    await db.commit()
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
