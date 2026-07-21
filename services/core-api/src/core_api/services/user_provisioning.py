"""Provision personal company + workspace for new users."""

from __future__ import annotations

from datetime import UTC, datetime

from sqlalchemy.ext.asyncio import AsyncSession

from core_api.folder_access import ROLE_OWNER
from core_api.models import Company, CompanyMember, User, Workspace, WorkspaceMember

PERSONAL_COMPANY_NAME = "Личное"
PERSONAL_WORKSPACE_TITLE = "Моё пространство"
PERSONAL_WORKSPACE_SLUG = "default"
COMPANY_KIND_PERSONAL = "personal"
COMPANY_KIND_TEAM = "team"


async def provision_personal_org(db: AsyncSession, user: User) -> Workspace:
    """Create personal company, membership, workspace, and workspace membership."""
    now = datetime.now(UTC).replace(tzinfo=None)
    company = Company(
        name=PERSONAL_COMPANY_NAME,
        owner_id=user.id,
        plan_id=1,
        kind=COMPANY_KIND_PERSONAL,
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

    workspace = Workspace(
        title=PERSONAL_WORKSPACE_TITLE,
        slug=PERSONAL_WORKSPACE_SLUG,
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
    return workspace
