"""Folder members, folder documents, and user search routes."""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from logbook_common.rate_limit import RateLimitExceeded, enforce_rate_limit
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from core_api.api.notifications import create_folder_invite_notification
from core_api.auth.deps import get_current_user
from core_api.db import get_db
from core_api.folder_access import (
    ROLE_MEMBER,
    ROLE_OWNER,
    folder_is_shared,
    member_role_slug,
    user_display_name,
)
from core_api.folder_serialize import serialize_folder
from core_api.models import Document, Folder, FolderMember, User
from core_api.models.user_prefs import PIN_DOCUMENT, PIN_FOLDER
from core_api.realtime import (
    get_redis_for_rate_limit,
    publish_folder_members_changed,
    publish_folder_pin_changed,
)
from core_api.schemas import (
    DocumentListItem,
    FolderMemberAdd,
    FolderMemberOut,
    FolderOut,
    FolderUpdate,
    InviteCreate,
    InviteOut,
    PinUpdate,
    UserSearchHit,
)
from core_api.services.pins import load_pinned_ids, set_entity_pinned
from core_api.settings import Settings, get_settings

router = APIRouter(tags=["folders"])


async def _load_folder_with_members(
    db: AsyncSession,
    folder_id: int,
) -> Folder | None:
    """Load folder with members and their users."""
    result = await db.execute(
        select(Folder)
        .options(
            selectinload(Folder.members).selectinload(FolderMember.user),
            selectinload(Folder.owner),
        )
        .where(Folder.id == folder_id)
    )
    return result.scalar_one_or_none()


def _require_folder_member(folder: Folder, user_id: int) -> FolderMember:
    """Return membership row or 404."""
    for member in folder.members:
        if member.user_id == user_id:
            return member
    if folder.owner_id == user_id:
        # Owner without membership row (should not happen after backfill)
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found")
    raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found")


def _require_folder_owner(folder: Folder, user_id: int) -> None:
    """Raise 403 if user is not the folder owner."""
    if folder.owner_id != user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the folder owner can manage members",
        )


def _member_out(member: FolderMember) -> FolderMemberOut:
    """Serialize a folder member."""
    user = member.user
    return FolderMemberOut(
        id=user.id,
        login=user.login,
        email=user.email,
        name=user_display_name(user),
        role=member_role_slug(member.role_id),
        avatar_url=user.avatar_url,
    )


@router.get("/users/search", response_model=list[UserSearchHit])
async def search_users(
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    q: Annotated[str, Query(min_length=2, max_length=128)],
) -> list[UserSearchHit]:
    """Search users by login or email for folder invites."""
    needle = q.strip()
    if len(needle) < 2:
        return []

    pattern = f"%{needle}%"
    result = await db.execute(
        select(User)
        .where(
            User.id != user.id,
            User.is_active.is_(True),
            or_(
                User.login.ilike(pattern),
                User.email.ilike(pattern),
            ),
        )
        .order_by(User.login.asc())
        .limit(10)
    )
    users = list(result.scalars().all())
    return [
        UserSearchHit(
            id=item.id,
            login=item.login,
            email=item.email,
            name=item.name,
            surname=item.surname,
            avatar_url=item.avatar_url,
        )
        for item in users
    ]


@router.get("/folders/{folder_id}/members", response_model=list[FolderMemberOut])
async def list_folder_members(
    folder_id: int,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> list[FolderMemberOut]:
    """List members of a folder (membership required)."""
    folder = await _load_folder_with_members(db, folder_id)
    if folder is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found")
    _require_folder_member(folder, user.id)
    return [_member_out(member) for member in folder.members]


@router.post(
    "/folders/{folder_id}/members",
    response_model=FolderMemberOut,
    status_code=status.HTTP_201_CREATED,
)
async def add_folder_member(
    folder_id: int,
    payload: FolderMemberAdd,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> FolderMemberOut:
    """Add a platform user as a folder member (owner only)."""
    folder = await _load_folder_with_members(db, folder_id)
    if folder is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found")
    _require_folder_owner(folder, user.id)

    if payload.user_id == user.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot add yourself",
        )

    existing = next(
        (m for m in folder.members if m.user_id == payload.user_id),
        None,
    )
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="User is already a member",
        )

    target = await db.get(User, payload.user_id)
    if target is None or not target.is_active:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found",
        )

    # Build response before commit: async sessions expire attrs after commit,
    # and reloading Folder can return a stale members collection from the
    # identity map (selectinload does not always repopulate).
    out = FolderMemberOut(
        id=target.id,
        login=target.login,
        email=target.email,
        name=user_display_name(target),
        role="member",
        avatar_url=target.avatar_url,
    )
    membership = FolderMember(
        folder_id=folder.id,
        user_id=target.id,
        role_id=ROLE_MEMBER,
        joined_at=datetime.now(UTC),
    )
    folder.members.append(membership)
    await db.commit()
    return out


@router.post(
    "/folders/{folder_id}/invites",
    response_model=InviteOut,
    status_code=status.HTTP_201_CREATED,
)
async def invite_folder_member(
    folder_id: int,
    payload: InviteCreate,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> InviteOut:
    """Create a pending folder invite (owner only). Access after accept."""
    folder = await _load_folder_with_members(db, folder_id)
    if folder is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found")
    _require_folder_owner(folder, user.id)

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

    invite, _notification = await create_folder_invite_notification(
        db,
        folder=folder,
        inviter=user,
        invitee=target,
    )
    return InviteOut(
        id=invite.id,
        kind="folder",
        status="pending",
        folder_id=invite.folder_id,
        company_id=None,
        inviter_id=invite.inviter_id,
        invitee_id=invite.invitee_id,
        created_at=invite.created_at,
    )


@router.delete(
    "/folders/{folder_id}/members/{user_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
async def remove_folder_member(
    folder_id: int,
    user_id: int,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> None:
    """Remove a non-owner member (folder owner only)."""
    folder = await _load_folder_with_members(db, folder_id)
    if folder is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found")
    _require_folder_owner(folder, user.id)

    if user_id == folder.owner_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot remove the folder owner",
        )

    membership = next(
        (m for m in folder.members if m.user_id == user_id),
        None,
    )
    if membership is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found")
    if membership.role_id == ROLE_OWNER:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot remove the folder owner",
        )

    await db.delete(membership)
    await db.commit()
    await publish_folder_members_changed(
        db,
        folder_id,
        extra_user_ids={user_id},
    )


@router.delete(
    "/folders/{folder_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
async def delete_folder(
    folder_id: int,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> None:
    """Delete a folder (owner only). Documents are moved to workspace root."""
    folder = await _load_folder_with_members(db, folder_id)
    if folder is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found")
    _require_folder_owner(folder, user.id)

    await publish_folder_members_changed(db, folder_id)
    await db.delete(folder)
    await db.commit()


@router.patch("/folders/{folder_id}", response_model=FolderOut)
async def update_folder(
    folder_id: int,
    payload: FolderUpdate,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> FolderOut:
    """Update folder title, subtitle, and/or cover (owner only)."""
    fields_set = payload.model_fields_set
    if not fields_set.intersection({"title", "subtitle", "color_key"}):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Укажите title, subtitle и/или color_key",
        )

    redis = await get_redis_for_rate_limit()
    try:
        await enforce_rate_limit(
            key=f"folder:patch:{user.id}",
            limit=settings.document_patch_rate_limit,
            window_seconds=settings.document_patch_rate_window_seconds,
            redis=redis,
            detail="Слишком много изменений папок. Подождите минуту.",
        )
    except RateLimitExceeded as exc:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=exc.detail,
        ) from exc

    folder = await _load_folder_with_members(db, folder_id)
    if folder is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found")
    _require_folder_owner(folder, user.id)

    changed = False
    if (
        "title" in fields_set
        and payload.title is not None
        and folder.title != payload.title
    ):
        folder.title = payload.title
        changed = True
    if (
        "subtitle" in fields_set
        and payload.subtitle is not None
        and folder.subtitle != payload.subtitle
    ):
        folder.subtitle = payload.subtitle
        changed = True
    if (
        "color_key" in fields_set
        and payload.color_key is not None
        and folder.color_key != payload.color_key
    ):
        folder.color_key = payload.color_key
        changed = True

    if changed:
        await db.commit()

    pinned_folder_ids = await load_pinned_ids(
        db,
        user_id=user.id,
        entity_type=PIN_FOLDER,
    )
    return serialize_folder(
        folder,
        user.id,
        pinned=folder.id in pinned_folder_ids,
    )


@router.post(
    "/folders/{folder_id}/leave",
    status_code=status.HTTP_204_NO_CONTENT,
)
async def leave_folder(
    folder_id: int,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> None:
    """Leave a shared folder.

    Non-owners are removed from members. Folder owners of shared folders transfer
    ownership to the earliest joined member and then leave.
    """
    folder = await _load_folder_with_members(db, folder_id)
    if folder is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found")

    membership = next(
        (m for m in folder.members if m.user_id == user.id),
        None,
    )
    if membership is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found")

    if folder.owner_id == user.id:
        if not folder_is_shared(folder.members):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Folder owner cannot leave; delete the folder instead",
            )

        successors = sorted(
            [member for member in folder.members if member.user_id != user.id],
            key=lambda member: member.joined_at,
        )
        if not successors:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="No members to transfer ownership to",
            )

        successor = successors[0]
        successor.role_id = ROLE_OWNER
        folder.owner_id = successor.user_id
        await db.delete(membership)
        await db.commit()
        await publish_folder_members_changed(
            db,
            folder_id,
            extra_user_ids={user.id, successor.user_id},
        )
        return

    if membership.role_id == ROLE_OWNER:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Folder owner cannot leave; delete the folder instead",
        )

    await db.delete(membership)
    await db.commit()
    await publish_folder_members_changed(
        db,
        folder_id,
        extra_user_ids={user.id},
    )


@router.get(
    "/folders/{folder_id}/documents",
    response_model=list[DocumentListItem],
)
async def list_folder_documents(
    folder_id: int,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> list[DocumentListItem]:
    """List documents in a folder (folder membership required)."""
    folder = await _load_folder_with_members(db, folder_id)
    if folder is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found")
    _require_folder_member(folder, user.id)

    result = await db.execute(
        select(Document)
        .options(
            selectinload(Document.report),
            selectinload(Document.assets),
        )
        .where(
            Document.folder_id == folder_id,
            Document.deleted_at.is_(None),
        )
        .order_by(Document.updated_at.desc())
    )
    documents = list(result.scalars().unique().all())
    pinned_doc_ids = await load_pinned_ids(
        db,
        user_id=user.id,
        entity_type=PIN_DOCUMENT,
    )
    return [
        DocumentListItem(
            id=doc.id,
            workspace_id=doc.workspace_id,
            folder_id=doc.folder_id,
            title=doc.title,
            status=doc.status,
            created_at=doc.created_at,
            updated_at=doc.updated_at,
            report_type_id=doc.report_type_id,
            has_report=doc.report is not None,
            asset_count=len(doc.assets),
            pinned=doc.id in pinned_doc_ids,
        )
        for doc in documents
    ]


@router.put(
    "/folders/{folder_id}/pin",
    status_code=status.HTTP_204_NO_CONTENT,
)
async def set_folder_pin(
    folder_id: int,
    payload: PinUpdate,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> None:
    """Pin or unpin a folder for the current user."""
    folder = await _load_folder_with_members(db, folder_id)
    if folder is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found")
    _require_folder_member(folder, user.id)

    await set_entity_pinned(
        db,
        user_id=user.id,
        entity_type=PIN_FOLDER,
        entity_id=folder_id,
        pinned=payload.pinned,
    )
    await db.commit()
    await publish_folder_pin_changed(
        user.id,
        folder_id=folder_id,
        pinned=payload.pinned,
    )


# Re-export helpers used by workspaces router
__all__ = [
    "router",
    "user_display_name",
    "member_role_slug",
    "ROLE_OWNER",
    "ROLE_MEMBER",
]
