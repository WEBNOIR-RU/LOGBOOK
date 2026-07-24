"""In-app notifications and invite accept/decline."""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from core_api.auth.deps import get_current_user
from core_api.broker import enqueue_notification_deliver
from core_api.db import get_db
from core_api.folder_access import ROLE_MEMBER, user_display_name
from core_api.models import (
    Company,
    CompanyMember,
    Folder,
    FolderMember,
    Invite,
    Notification,
    User,
)
from core_api.realtime import (
    publish_folder_members_changed,
    publish_notification_created,
)
from core_api.schemas import NotificationOut
from core_api.services.web_push import send_push_for_notification

router = APIRouter(tags=["notifications"])


async def notify_user_inbox(
    db: AsyncSession,
    *,
    user_id: int,
    notification_id: int,
) -> None:
    """Fan-out inbox updates over SSE and Web Push."""
    await publish_notification_created(user_id, notification_id=notification_id)
    await send_push_for_notification(
        db,
        user_id=user_id,
        notification_id=notification_id,
    )


def _notification_out(row: Notification) -> NotificationOut:
    """Serialize a notification with optional invite status."""
    invite_status = row.invite.status if row.invite is not None else None
    return NotificationOut(
        id=row.id,
        kind=row.kind,  # type: ignore[arg-type]
        title=row.title,
        body=row.body,
        invite_id=row.invite_id,
        payload=dict(row.payload or {}),
        is_read=row.is_read,
        created_at=row.created_at,
        invite_status=invite_status,  # type: ignore[arg-type]
    )


async def _load_user_notification(
    db: AsyncSession,
    *,
    notification_id: int,
    user_id: int,
) -> Notification | None:
    """Load notification owned by user, with invite."""
    result = await db.execute(
        select(Notification)
        .options(selectinload(Notification.invite))
        .where(
            Notification.id == notification_id,
            Notification.user_id == user_id,
        )
    )
    return result.scalar_one_or_none()


def _mark_read(notification: Notification, *, now: datetime) -> None:
    """Mark notification read if needed."""
    if notification.is_read:
        return
    notification.is_read = True
    notification.read_at = now


@router.get("/notifications", response_model=list[NotificationOut])
async def list_notifications(
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> list[NotificationOut]:
    """List inbox notifications for the current user (newest first)."""
    result = await db.execute(
        select(Notification)
        .options(selectinload(Notification.invite))
        .where(Notification.user_id == user.id)
        .order_by(Notification.created_at.desc())
        .limit(100)
    )
    rows = list(result.scalars().all())
    return [_notification_out(row) for row in rows]


@router.post(
    "/notifications/read-all",
    status_code=status.HTTP_204_NO_CONTENT,
)
async def mark_all_notifications_read(
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> None:
    """Mark all of the current user's notifications as read."""
    now = datetime.now(UTC)
    await db.execute(
        update(Notification)
        .where(
            Notification.user_id == user.id,
            Notification.is_read.is_(False),
        )
        .values(is_read=True, read_at=now)
    )
    await db.commit()


@router.post(
    "/notifications/{notification_id}/read",
    response_model=NotificationOut,
)
async def mark_notification_read(
    notification_id: int,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> NotificationOut:
    """Mark a single notification as read."""
    notification = await _load_user_notification(
        db,
        notification_id=notification_id,
        user_id=user.id,
    )
    if notification is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found")
    _mark_read(notification, now=datetime.now(UTC))
    await db.commit()
    notification = await _load_user_notification(
        db,
        notification_id=notification_id,
        user_id=user.id,
    )
    assert notification is not None
    return _notification_out(notification)


@router.post(
    "/notifications/{notification_id}/accept",
    response_model=NotificationOut,
)
async def accept_notification(
    notification_id: int,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> NotificationOut:
    """Accept a pending folder/company invite linked to the notification."""
    notification = await _load_user_notification(
        db,
        notification_id=notification_id,
        user_id=user.id,
    )
    if notification is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found")
    invite = notification.invite
    if invite is None or invite.invitee_id != user.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Notification has no pending invite",
        )
    if invite.status != "pending":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Invite is no longer pending",
        )

    now = datetime.now(UTC)
    accepted_notification_id: int | None = None
    accepted_folder_id: int | None = None
    inviter_id: int | None = None

    if invite.kind == "folder":
        assert invite.folder_id is not None
        folder = await db.get(Folder, invite.folder_id)
        if folder is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Folder not found",
            )
        existing = await db.execute(
            select(FolderMember).where(
                FolderMember.folder_id == folder.id,
                FolderMember.user_id == user.id,
            )
        )
        if existing.scalar_one_or_none() is None:
            db.add(
                FolderMember(
                    folder_id=folder.id,
                    user_id=user.id,
                    role_id=ROLE_MEMBER,
                    joined_at=now,
                )
            )

        invitee_name = user_display_name(user)
        accepted_payload: dict[str, Any] = {
            "folder_id": folder.id,
            "folder_title": folder.title,
            "invitee_id": user.id,
            "invitee_name": invitee_name,
            "invite_id": invite.id,
        }
        accepted_row = Notification(
            user_id=invite.inviter_id,
            kind="folder_invite_accepted",
            title="Приглашение принято",
            body=(f"{invitee_name} принял(а) приглашение в папку «{folder.title}»"),
            invite_id=invite.id,
            payload=accepted_payload,
            is_read=False,
            created_at=now,
        )
        db.add(accepted_row)
        await db.flush()
        accepted_notification_id = accepted_row.id
        accepted_folder_id = folder.id
        inviter_id = invite.inviter_id
    elif invite.kind == "company":
        assert invite.company_id is not None
        company = await db.get(Company, invite.company_id)
        if company is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Company not found",
            )
        existing = await db.execute(
            select(CompanyMember).where(
                CompanyMember.company_id == company.id,
                CompanyMember.user_id == user.id,
            )
        )
        if existing.scalar_one_or_none() is None:
            db.add(
                CompanyMember(
                    company_id=company.id,
                    user_id=user.id,
                    role_id=ROLE_MEMBER,
                    joined_at=now.replace(tzinfo=None),
                )
            )
        from core_api.services.company_service import ensure_team_workspace_membership

        await ensure_team_workspace_membership(
            db,
            company_id=company.id,
            user_id=user.id,
        )
    else:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported invite kind",
        )

    invite.status = "accepted"
    invite.responded_at = now
    _mark_read(notification, now=now)
    await db.commit()

    if (
        accepted_folder_id is not None
        and accepted_notification_id is not None
        and inviter_id is not None
    ):
        await publish_folder_members_changed(db, accepted_folder_id)
        await notify_user_inbox(
            db,
            user_id=inviter_id,
            notification_id=accepted_notification_id,
        )

    notification = await _load_user_notification(
        db,
        notification_id=notification_id,
        user_id=user.id,
    )
    assert notification is not None
    return _notification_out(notification)


@router.post(
    "/notifications/{notification_id}/decline",
    response_model=NotificationOut,
)
async def decline_notification(
    notification_id: int,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> NotificationOut:
    """Decline a pending invite linked to the notification."""
    notification = await _load_user_notification(
        db,
        notification_id=notification_id,
        user_id=user.id,
    )
    if notification is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found")
    invite = notification.invite
    if invite is None or invite.invitee_id != user.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Notification has no pending invite",
        )
    if invite.status != "pending":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Invite is no longer pending",
        )

    now = datetime.now(UTC)
    invite.status = "declined"
    invite.responded_at = now
    _mark_read(notification, now=now)
    await db.commit()

    notification = await _load_user_notification(
        db,
        notification_id=notification_id,
        user_id=user.id,
    )
    assert notification is not None
    return _notification_out(notification)


async def create_folder_invite_notification(
    db: AsyncSession,
    *,
    folder: Folder,
    inviter: User,
    invitee: User,
) -> tuple[Invite, Notification]:
    """Create pending folder invite + notification; queue deliver via outbox."""
    pending = await db.execute(
        select(Invite).where(
            Invite.kind == "folder",
            Invite.folder_id == folder.id,
            Invite.invitee_id == invitee.id,
            Invite.status == "pending",
        )
    )
    if pending.scalar_one_or_none() is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Invite already pending",
        )

    member_row = await db.execute(
        select(FolderMember.user_id).where(
            FolderMember.folder_id == folder.id,
            FolderMember.user_id == invitee.id,
        )
    )
    if member_row.scalar_one_or_none() is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="User is already a member",
        )

    now = datetime.now(UTC)
    inviter_name = user_display_name(inviter)
    invite = Invite(
        kind="folder",
        folder_id=folder.id,
        company_id=None,
        inviter_id=inviter.id,
        invitee_id=invitee.id,
        status="pending",
        created_at=now,
    )
    db.add(invite)
    await db.flush()

    payload: dict[str, Any] = {
        "folder_id": folder.id,
        "folder_title": folder.title,
        "inviter_id": inviter.id,
        "inviter_name": inviter_name,
        "email": invitee.email,
        "title": f"{inviter_name} пригласил(а) вас",
        "body": (
            f"Вас пригласили в папку «{folder.title}». "
            "Примите приглашение, чтобы получить доступ."
        ),
    }
    notification = Notification(
        user_id=invitee.id,
        kind="folder_invite",
        title=str(payload["title"]),
        body=str(payload["body"]),
        invite_id=invite.id,
        payload=payload,
        is_read=False,
        created_at=now,
    )
    db.add(notification)
    await db.flush()
    await enqueue_notification_deliver(
        db,
        notification_id=notification.id,
        user_id=invitee.id,
        kind="folder_invite",
        payload=payload,
    )
    await db.commit()
    await db.refresh(invite)
    await db.refresh(notification)
    await notify_user_inbox(
        db,
        user_id=invitee.id,
        notification_id=notification.id,
    )
    return invite, notification


async def create_company_invite_notification(
    db: AsyncSession,
    *,
    company: Company,
    inviter: User,
    invitee: User,
) -> tuple[Invite, Notification]:
    """Create pending company invite + notification; queue deliver via outbox."""
    pending = await db.execute(
        select(Invite).where(
            Invite.kind == "company",
            Invite.company_id == company.id,
            Invite.invitee_id == invitee.id,
            Invite.status == "pending",
        )
    )
    if pending.scalar_one_or_none() is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Invite already pending",
        )

    member_row = await db.execute(
        select(CompanyMember.id).where(
            CompanyMember.company_id == company.id,
            CompanyMember.user_id == invitee.id,
        )
    )
    if member_row.scalar_one_or_none() is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="User is already a member",
        )

    now = datetime.now(UTC)
    inviter_name = user_display_name(inviter)
    invite = Invite(
        kind="company",
        folder_id=None,
        company_id=company.id,
        inviter_id=inviter.id,
        invitee_id=invitee.id,
        status="pending",
        created_at=now,
    )
    db.add(invite)
    await db.flush()

    payload: dict[str, Any] = {
        "company_id": company.id,
        "company_name": company.name,
        "inviter_id": inviter.id,
        "inviter_name": inviter_name,
        "email": invitee.email,
        "title": "Приглашение в компанию",
        "body": (
            f"{inviter_name} приглашает вас в «{company.name}». "
            "Примите приглашение, чтобы присоединиться."
        ),
    }
    notification = Notification(
        user_id=invitee.id,
        kind="company_invite",
        title=str(payload["title"]),
        body=str(payload["body"]),
        invite_id=invite.id,
        payload=payload,
        is_read=False,
        created_at=now,
    )
    db.add(notification)
    await db.flush()
    await enqueue_notification_deliver(
        db,
        notification_id=notification.id,
        user_id=invitee.id,
        kind="company_invite",
        payload=payload,
    )
    await db.commit()
    await db.refresh(invite)
    await db.refresh(notification)
    await notify_user_inbox(
        db,
        user_id=invitee.id,
        notification_id=notification.id,
    )
    return invite, notification


async def count_company_pending_invites(
    db: AsyncSession,
    *,
    company_id: int,
) -> int:
    """Count outgoing pending invites for a company."""
    result = await db.execute(
        select(func.count())
        .select_from(Invite)
        .where(
            Invite.kind == "company",
            Invite.company_id == company_id,
            Invite.status == "pending",
        )
    )
    return int(result.scalar_one())
