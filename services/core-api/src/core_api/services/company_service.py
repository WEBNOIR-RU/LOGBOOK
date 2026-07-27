"""Team company business logic."""

from __future__ import annotations

import re
import unicodedata
from datetime import UTC, datetime

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from core_api.folder_access import ROLE_MEMBER, ROLE_OWNER, user_display_name
from core_api.models import Company, CompanyMember, User, Workspace, WorkspaceMember
from core_api.schemas import CompanyMemberOut, CompanyRoleSlug
from core_api.services.plan_limits import (
    LIMIT_ALLOW_TEAM_COMPANY,
    get_plan_limit_value,
)
from core_api.services.user_provisioning import COMPANY_KIND_TEAM

# Fallback when ``allow_team_company`` limit row is missing (pre-migration).
PROFI_PLAN_IDS = frozenset({3, 4, 5})
ROLE_ADMIN = 3

# Temporarily off while the company product model is being redesigned.
TEAM_COMPANY_CREATION_ENABLED = False
TEAM_COMPANY_CREATION_DISABLED_DETAIL = (
    "Создание компаний временно недоступно — мы дорабатываем это решение. "
    "Присоединиться по приглашению по-прежнему можно."
)


async def can_create_team_company(db: AsyncSession, user: User) -> bool:
    """Return True when the user's plan allows creating a team company."""
    if not TEAM_COMPANY_CREATION_ENABLED:
        return False
    value = await get_plan_limit_value(
        db,
        plan_id=user.plan_id,
        limit_key=LIMIT_ALLOW_TEAM_COMPANY,
        default=-1,
    )
    if value < 0:
        return user.plan_id in PROFI_PLAN_IDS
    return value >= 1


def company_role_slug(role_id: int) -> CompanyRoleSlug:
    """Map company role_id to API slug."""
    if role_id == ROLE_OWNER:
        return "owner"
    if role_id == ROLE_ADMIN:
        return "admin"
    return "member"


def slugify_company_name(name: str) -> str:
    """Build a URL-safe workspace slug from a company name."""
    normalized = unicodedata.normalize("NFKD", name.strip().lower())
    ascii_text = normalized.encode("ascii", "ignore").decode("ascii")
    slug = re.sub(r"[^a-z0-9]+", "-", ascii_text).strip("-")
    return slug[:120] or "main"


async def user_has_team_company(db: AsyncSession, user_id: int) -> bool:
    """Return True if the user already belongs to a team company."""
    result = await db.execute(
        select(CompanyMember.id)
        .join(Company, Company.id == CompanyMember.company_id)
        .where(
            CompanyMember.user_id == user_id,
            Company.kind == COMPANY_KIND_TEAM,
        )
        .limit(1),
    )
    return result.scalar_one_or_none() is not None


async def get_user_team_membership(
    db: AsyncSession,
    user_id: int,
) -> tuple[Company, CompanyMember, Workspace] | None:
    """Return team company, membership, and primary workspace for the user."""
    result = await db.execute(
        select(CompanyMember, Company)
        .join(Company, Company.id == CompanyMember.company_id)
        .where(
            CompanyMember.user_id == user_id,
            Company.kind == COMPANY_KIND_TEAM,
        )
        .limit(1),
    )
    row = result.first()
    if row is None:
        return None

    membership, company = row
    workspace_result = await db.execute(
        select(Workspace)
        .where(Workspace.company_id == company.id)
        .order_by(Workspace.id)
        .limit(1),
    )
    workspace = workspace_result.scalar_one_or_none()
    if workspace is None:
        return None
    return company, membership, workspace


async def count_company_members(db: AsyncSession, company_id: int) -> int:
    """Count members in a company."""
    result = await db.execute(
        select(func.count())
        .select_from(CompanyMember)
        .where(CompanyMember.company_id == company_id),
    )
    return int(result.scalar_one())


async def require_team_company_access(
    db: AsyncSession,
    *,
    company_id: int,
    user_id: int,
    manager_only: bool = False,
) -> tuple[Company, CompanyMember]:
    """Load team company and membership; enforce access rules."""
    result = await db.execute(
        select(CompanyMember, Company)
        .join(Company, Company.id == CompanyMember.company_id)
        .where(
            CompanyMember.company_id == company_id,
            CompanyMember.user_id == user_id,
            Company.kind == COMPANY_KIND_TEAM,
        ),
    )
    row = result.first()
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found")

    membership, company = row
    if manager_only and membership.role_id not in {ROLE_OWNER, ROLE_ADMIN}:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only company managers can perform this action",
        )
    return company, membership


async def require_team_company_owner(
    db: AsyncSession,
    *,
    company_id: int,
    user_id: int,
) -> Company:
    """Load team company when the user is the owner."""
    company = await db.get(Company, company_id)
    if company is None or company.kind != COMPANY_KIND_TEAM:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found")
    if company.owner_id != user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the company owner can perform this action",
        )
    return company


async def unique_team_workspace_slug(
    db: AsyncSession,
    *,
    company_id: int,
    base_slug: str,
) -> str:
    """Ensure workspace slug is unique within the company."""
    slug = base_slug
    suffix = 2
    while True:
        existing = await db.execute(
            select(Workspace.id).where(
                Workspace.company_id == company_id,
                Workspace.slug == slug,
            ),
        )
        if existing.scalar_one_or_none() is None:
            return slug
        slug = f"{base_slug}-{suffix}"
        suffix += 1


async def create_team_company(
    db: AsyncSession,
    *,
    user: User,
    name: str,
    description: str | None,
    logo_url: str | None,
) -> tuple[Company, Workspace]:
    """Create a team company with default workspace for a PROFI+ user."""
    if not TEAM_COMPANY_CREATION_ENABLED:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=TEAM_COMPANY_CREATION_DISABLED_DETAIL,
        )
    if not await can_create_team_company(db, user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Company creation requires PROFI plan",
        )
    if await user_has_team_company(db, user.id):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="User already belongs to a team company",
        )

    now = datetime.now(UTC).replace(tzinfo=None)
    company = Company(
        name=name.strip(),
        owner_id=user.id,
        plan_id=user.plan_id,
        description=description.strip() if description else None,
        logo_url=logo_url.strip() if logo_url else None,
        kind=COMPANY_KIND_TEAM,
    )
    db.add(company)
    await db.flush()

    db.add(
        CompanyMember(
            company_id=company.id,
            user_id=user.id,
            role_id=ROLE_OWNER,
            joined_at=now,
        ),
    )

    base_slug = slugify_company_name(name)
    slug = await unique_team_workspace_slug(
        db,
        company_id=company.id,
        base_slug=base_slug,
    )
    workspace = Workspace(
        title=name.strip(),
        slug=slug,
        company_id=company.id,
        owner_id=user.id,
        created_at=now,
        updated_at=now,
    )
    db.add(workspace)
    await db.flush()

    db.add(
        WorkspaceMember(
            workspace_id=workspace.id,
            user_id=user.id,
            role_id=ROLE_OWNER,
        ),
    )
    return company, workspace


async def ensure_team_workspace_membership(
    db: AsyncSession,
    *,
    company_id: int,
    user_id: int,
) -> None:
    """Add workspace membership for a team company member if missing."""
    workspace_result = await db.execute(
        select(Workspace)
        .where(Workspace.company_id == company_id)
        .order_by(Workspace.id)
        .limit(1),
    )
    workspace = workspace_result.scalar_one_or_none()
    if workspace is None:
        return

    existing = await db.execute(
        select(WorkspaceMember.user_id).where(
            WorkspaceMember.workspace_id == workspace.id,
            WorkspaceMember.user_id == user_id,
        ),
    )
    if existing.scalar_one_or_none() is not None:
        return

    db.add(
        WorkspaceMember(
            workspace_id=workspace.id,
            user_id=user_id,
            role_id=ROLE_MEMBER,
        ),
    )


async def list_company_members(
    db: AsyncSession,
    company_id: int,
) -> list[tuple[CompanyMember, User]]:
    """Return company members with user rows loaded."""
    result = await db.execute(
        select(CompanyMember)
        .where(CompanyMember.company_id == company_id)
        .order_by(CompanyMember.joined_at, CompanyMember.id),
    )
    members = list(result.scalars().all())
    if not members:
        return []

    user_ids = [member.user_id for member in members]
    users_result = await db.execute(select(User).where(User.id.in_(user_ids)))
    users_by_id = {user.id: user for user in users_result.scalars().all()}
    return [
        (member, users_by_id[member.user_id])
        for member in members
        if member.user_id in users_by_id
    ]


def serialize_member(member: CompanyMember, user: User) -> CompanyMemberOut:
    """Build API payload for a company member."""
    return CompanyMemberOut(
        id=member.id,
        user_id=user.id,
        login=user.login,
        email=user.email,
        name=user_display_name(user),
        role=company_role_slug(member.role_id),
        department=None,
        avatar_url=user.avatar_url or "",
        joined_at=member.joined_at,
    )
