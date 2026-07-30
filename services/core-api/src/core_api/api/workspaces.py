"""Workspace / folder / document routes."""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from logbook_common.rate_limit import RateLimitExceeded, enforce_rate_limit
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from core_api.auth.deps import get_current_user
from core_api.db import get_db
from core_api.folder_access import (
    ROLE_OWNER,
    folder_visibility,
    member_role_slug,
    user_display_name,
)
from core_api.models import (
    Document,
    Folder,
    FolderMember,
    User,
    Workspace,
    WorkspaceMember,
)
from core_api.models.user_prefs import PIN_DOCUMENT, PIN_FOLDER
from core_api.realtime import get_redis_for_rate_limit, publish_document_pin_changed
from core_api.schemas import (
    DocumentDetail,
    DocumentListItem,
    DocumentMove,
    FolderCreate,
    FolderMemberOut,
    FolderOut,
    PinUpdate,
    ReportStatus,
    TranscriptionStatus,
    WorkspaceOut,
)
from core_api.services.documents import create_document_with_audio, reprocess_document
from core_api.services.pins import load_pinned_ids, set_entity_pinned
from core_api.settings import Settings, get_settings

router = APIRouter(tags=["workspaces"])


async def _require_workspace_member(
    db: AsyncSession,
    *,
    user_id: int,
    workspace_id: int,
) -> Workspace:
    """Load workspace if the user is a member; else 404."""
    result = await db.execute(
        select(Workspace)
        .join(
            WorkspaceMember,
            WorkspaceMember.workspace_id == Workspace.id,
        )
        .where(
            Workspace.id == workspace_id,
            WorkspaceMember.user_id == user_id,
        )
    )
    workspace = result.scalar_one_or_none()
    if workspace is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found")
    return workspace


async def _is_workspace_member(
    db: AsyncSession,
    *,
    user_id: int,
    workspace_id: int,
) -> bool:
    """Return True if user belongs to the workspace."""
    result = await db.execute(
        select(WorkspaceMember.user_id).where(
            WorkspaceMember.workspace_id == workspace_id,
            WorkspaceMember.user_id == user_id,
        )
    )
    return result.scalar_one_or_none() is not None


async def _is_folder_member(
    db: AsyncSession,
    *,
    user_id: int,
    folder_id: int,
) -> bool:
    """Return True if user is a member of the folder."""
    result = await db.execute(
        select(FolderMember.user_id).where(
            FolderMember.folder_id == folder_id,
            FolderMember.user_id == user_id,
        )
    )
    return result.scalar_one_or_none() is not None


def _serialize_folder(
    folder: Folder,
    viewer_id: int,
    *,
    pinned: bool = False,
) -> FolderOut:
    """Build FolderOut with derived visibility/origin for the viewer."""
    members_out: list[FolderMemberOut] = []
    for membership in folder.members:
        member_user = membership.user
        members_out.append(
            FolderMemberOut(
                id=member_user.id,
                login=member_user.login,
                email=member_user.email,
                name=user_display_name(member_user),
                role=member_role_slug(membership.role_id),
                avatar_url=member_user.avatar_url,
            )
        )

    owner = folder.owner
    owner_name = user_display_name(owner) if owner is not None else ""
    is_owner = folder.owner_id == viewer_id
    visibility = folder_visibility(folder.members)

    return FolderOut(
        id=folder.id,
        workspace_id=folder.workspace_id,
        title=folder.title,
        color_key=folder.color_key,
        sort_order=folder.sort_order,
        created_at=folder.created_at,
        owner_id=folder.owner_id,
        owner_name=owner_name,
        visibility=visibility,
        origin="owned" if is_owner else "invited",
        member_count=max(len(folder.members), 1),
        members=members_out,
        pinned=pinned,
    )


def _document_list_item(doc: Document, *, pinned: bool = False) -> DocumentListItem:
    """Serialize a document list row."""
    return DocumentListItem(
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
        pinned=pinned,
    )


@router.get("/workspaces", response_model=list[WorkspaceOut])
async def list_workspaces(
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> list[Workspace]:
    """List workspaces the current user belongs to."""
    result = await db.execute(
        select(Workspace)
        .join(
            WorkspaceMember,
            WorkspaceMember.workspace_id == Workspace.id,
        )
        .where(WorkspaceMember.user_id == user.id)
        .order_by(Workspace.id)
    )
    return list(result.scalars().unique().all())


@router.get("/workspaces/{workspace_id}/folders", response_model=list[FolderOut])
async def list_folders(
    workspace_id: int,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> list[FolderOut]:
    """List folders accessible to the user in this workspace plus invited ones."""
    await _require_workspace_member(db, user_id=user.id, workspace_id=workspace_id)

    result = await db.execute(
        select(Folder)
        .options(
            selectinload(Folder.members).selectinload(FolderMember.user),
            selectinload(Folder.owner),
        )
        .join(FolderMember, FolderMember.folder_id == Folder.id)
        .where(FolderMember.user_id == user.id)
        .order_by(Folder.sort_order, Folder.id)
    )
    folders = list(result.scalars().unique().all())

    # Prefer workspace-owned folders first, then invited from elsewhere
    in_workspace = [f for f in folders if f.workspace_id == workspace_id]
    invited = [f for f in folders if f.workspace_id != workspace_id]
    ordered = in_workspace + invited
    pinned_folder_ids = await load_pinned_ids(
        db,
        user_id=user.id,
        entity_type=PIN_FOLDER,
    )
    return [
        _serialize_folder(
            folder,
            user.id,
            pinned=folder.id in pinned_folder_ids,
        )
        for folder in ordered
    ]


@router.post(
    "/workspaces/{workspace_id}/folders",
    response_model=FolderOut,
    status_code=status.HTTP_201_CREATED,
)
async def create_folder(
    workspace_id: int,
    payload: FolderCreate,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> FolderOut:
    """Create a folder owned by the current user."""
    await _require_workspace_member(db, user_id=user.id, workspace_id=workspace_id)

    now = datetime.now(UTC).replace(tzinfo=None)
    folder = Folder(
        workspace_id=workspace_id,
        owner_id=user.id,
        title=payload.title.strip(),
        color_key=payload.color_key.strip() or "blue",
        sort_order=payload.sort_order,
        created_at=now,
    )
    db.add(folder)
    await db.flush()

    membership = FolderMember(
        folder_id=folder.id,
        user_id=user.id,
        role_id=ROLE_OWNER,
        joined_at=datetime.now(UTC),
    )
    db.add(membership)
    await db.commit()

    result = await db.execute(
        select(Folder)
        .options(
            selectinload(Folder.members).selectinload(FolderMember.user),
            selectinload(Folder.owner),
        )
        .where(Folder.id == folder.id)
    )
    created = result.scalar_one()
    return _serialize_folder(created, user.id)


@router.get(
    "/workspaces/{workspace_id}/documents",
    response_model=list[DocumentListItem],
)
async def list_documents(
    workspace_id: int,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> list[DocumentListItem]:
    """List non-deleted documents visible to the user in a workspace."""
    await _require_workspace_member(db, user_id=user.id, workspace_id=workspace_id)

    # Documents in folders the user belongs to, plus unfiled docs for workspace members
    accessible_folder_ids = select(FolderMember.folder_id).where(
        FolderMember.user_id == user.id,
    )
    result = await db.execute(
        select(Document)
        .options(
            selectinload(Document.report),
            selectinload(Document.assets),
        )
        .where(
            Document.workspace_id == workspace_id,
            Document.deleted_at.is_(None),
            or_(
                Document.folder_id.is_(None),
                Document.folder_id.in_(accessible_folder_ids),
            ),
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
        _document_list_item(doc, pinned=doc.id in pinned_doc_ids) for doc in documents
    ]


@router.post(
    "/workspaces/{workspace_id}/documents",
    response_model=DocumentDetail,
    status_code=status.HTTP_201_CREATED,
)
async def create_document(
    workspace_id: int,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    title: Annotated[str, Form()],
    audio: Annotated[UploadFile, File()],
    folder_id: Annotated[int | None, Form()] = None,
    report_type_id: Annotated[int | None, Form()] = None,
    duration_seconds: Annotated[int | None, Form()] = None,
) -> DocumentDetail:
    """Upload audio, create document rows, queue ASR via transactional outbox."""
    await _require_workspace_member(db, user_id=user.id, workspace_id=workspace_id)

    if folder_id is not None:
        ok = await _is_folder_member(db, user_id=user.id, folder_id=folder_id)
        if not ok:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Folder not found",
            )
        folder = await db.get(Folder, folder_id)
        if folder is None or folder.workspace_id != workspace_id:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Folder not found",
            )

    known_duration: int | None = None
    if duration_seconds is not None and duration_seconds > 0:
        known_duration = int(duration_seconds)

    settings = get_settings()
    document = await create_document_with_audio(
        db,
        settings=settings,
        user=user,
        workspace_id=workspace_id,
        title=title,
        audio=audio,
        folder_id=folder_id,
        report_type_id=report_type_id,
        known_duration_seconds=known_duration,
    )
    return _document_detail(document)


@router.post(
    "/documents/{document_id}/process",
    response_model=DocumentDetail,
)
async def process_document(
    document_id: int,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> DocumentDetail:
    """Re-queue ASR → LLM pipeline for an existing document."""
    document = await _load_accessible_document(db, user=user, document_id=document_id)
    updated = await reprocess_document(db, document=document)
    # reload relations after commit
    result = await db.execute(
        select(Document)
        .options(
            selectinload(Document.transcription),
            selectinload(Document.report),
        )
        .where(Document.id == updated.id)
    )
    return _document_detail(result.scalar_one())


@router.get("/documents/{document_id}", response_model=DocumentDetail)
async def get_document(
    document_id: int,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> DocumentDetail:
    """Get a document with transcription/report status."""
    document = await _load_accessible_document(db, user=user, document_id=document_id)
    pinned_doc_ids = await load_pinned_ids(
        db,
        user_id=user.id,
        entity_type=PIN_DOCUMENT,
    )
    return _document_detail(document, pinned=document.id in pinned_doc_ids)


@router.delete(
    "/documents/{document_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
async def delete_document(
    document_id: int,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> None:
    """Soft-delete a document (workspace members only)."""
    document = await _load_accessible_document(db, user=user, document_id=document_id)

    # Folder invitees may read shared docs but not delete them.
    is_ws_member = await _is_workspace_member(
        db,
        user_id=user.id,
        workspace_id=document.workspace_id,
    )
    if not is_ws_member:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found")

    now = datetime.now(UTC).replace(tzinfo=None)
    document.deleted_at = now
    document.updated_at = now
    await db.commit()


@router.patch("/documents/{document_id}", response_model=DocumentDetail)
async def move_document(
    document_id: int,
    payload: DocumentMove,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> DocumentDetail:
    """Move and/or rename a document (workspace members only)."""
    fields_set = payload.model_fields_set
    if "folder_id" not in fields_set and "title" not in fields_set:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Укажите title и/или folder_id",
        )

    redis = await get_redis_for_rate_limit()
    try:
        await enforce_rate_limit(
            key=f"doc:patch:{user.id}",
            limit=settings.document_patch_rate_limit,
            window_seconds=settings.document_patch_rate_window_seconds,
            redis=redis,
            detail="Слишком много изменений файлов. Подождите минуту.",
        )
    except RateLimitExceeded as exc:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=exc.detail,
        ) from exc

    document = await _load_accessible_document(db, user=user, document_id=document_id)

    # Folder invitees (non-workspace members) may read shared docs but not rearrange.
    is_ws_member = await _is_workspace_member(
        db,
        user_id=user.id,
        workspace_id=document.workspace_id,
    )
    if not is_ws_member:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found")

    changed = False

    if "folder_id" in fields_set:
        target_folder_id = payload.folder_id
        if target_folder_id is not None:
            ok = await _is_folder_member(
                db, user_id=user.id, folder_id=target_folder_id
            )
            if not ok:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Folder not found",
                )
            folder = await db.get(Folder, target_folder_id)
            if folder is None or folder.workspace_id != document.workspace_id:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Folder not found",
                )

        if document.folder_id != target_folder_id:
            document.folder_id = target_folder_id
            changed = True

    if "title" in fields_set and payload.title is not None:
        next_title = payload.title
        if document.title != next_title:
            document.title = next_title
            changed = True

    if changed:
        document.updated_at = datetime.now(UTC).replace(tzinfo=None)
        await db.commit()
        await db.refresh(document)

    pinned_doc_ids = await load_pinned_ids(
        db,
        user_id=user.id,
        entity_type=PIN_DOCUMENT,
    )
    return _document_detail(document, pinned=document.id in pinned_doc_ids)


def _document_detail(document: Document, *, pinned: bool = False) -> DocumentDetail:
    transcription = None
    if document.transcription is not None:
        transcription = TranscriptionStatus.model_validate(document.transcription)
    report = None
    if document.report is not None:
        report = ReportStatus.model_validate(document.report)

    return DocumentDetail(
        id=document.id,
        workspace_id=document.workspace_id,
        folder_id=document.folder_id,
        title=document.title,
        status=document.status,
        created_at=document.created_at,
        updated_at=document.updated_at,
        report_type_id=document.report_type_id,
        creator_id=document.creator_id,
        transcription=transcription,
        report=report,
        pinned=pinned,
    )


async def _load_accessible_document(
    db: AsyncSession,
    *,
    user: User,
    document_id: int,
) -> Document:
    """Load document if the user may access it; else 404."""
    result = await db.execute(
        select(Document)
        .options(
            selectinload(Document.transcription),
            selectinload(Document.report),
            selectinload(Document.assets),
        )
        .where(Document.id == document_id, Document.deleted_at.is_(None))
    )
    document = result.scalar_one_or_none()
    if document is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found")

    is_ws_member = await _is_workspace_member(
        db,
        user_id=user.id,
        workspace_id=document.workspace_id,
    )
    is_folder_ok = False
    if document.folder_id is not None:
        is_folder_ok = await _is_folder_member(
            db,
            user_id=user.id,
            folder_id=document.folder_id,
        )

    if not is_ws_member and not is_folder_ok:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found")

    if is_ws_member and document.folder_id is not None and not is_folder_ok:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found")

    return document


@router.put(
    "/documents/{document_id}/pin",
    status_code=status.HTTP_204_NO_CONTENT,
)
async def set_document_pin(
    document_id: int,
    payload: PinUpdate,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> None:
    """Pin or unpin a document for the current user."""
    document = await _load_accessible_document(db, user=user, document_id=document_id)
    await set_entity_pinned(
        db,
        user_id=user.id,
        entity_type=PIN_DOCUMENT,
        entity_id=document.id,
        pinned=payload.pinned,
    )
    await db.commit()
    await publish_document_pin_changed(
        user.id,
        document_id=document.id,
        pinned=payload.pinned,
    )
