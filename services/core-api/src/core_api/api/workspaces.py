"""Workspace / folder / document read routes."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from core_api.auth.deps import get_current_user
from core_api.db import get_db
from core_api.models import Document, Folder, User, Workspace, WorkspaceMember
from core_api.schemas import (
    DocumentDetail,
    DocumentListItem,
    FolderOut,
    ReportStatus,
    TranscriptionStatus,
    WorkspaceOut,
)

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
) -> list[Folder]:
    """List folders in a workspace (membership required)."""
    await _require_workspace_member(db, user_id=user.id, workspace_id=workspace_id)
    result = await db.execute(
        select(Folder)
        .where(Folder.workspace_id == workspace_id)
        .order_by(Folder.sort_order, Folder.id)
    )
    return list(result.scalars().all())


@router.get(
    "/workspaces/{workspace_id}/documents",
    response_model=list[DocumentListItem],
)
async def list_documents(
    workspace_id: int,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> list[Document]:
    """List non-deleted documents in a workspace."""
    await _require_workspace_member(db, user_id=user.id, workspace_id=workspace_id)
    result = await db.execute(
        select(Document)
        .where(
            Document.workspace_id == workspace_id,
            Document.deleted_at.is_(None),
        )
        .order_by(Document.updated_at.desc())
    )
    return list(result.scalars().all())


@router.get("/documents/{document_id}", response_model=DocumentDetail)
async def get_document(
    document_id: int,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> DocumentDetail:
    """Get a document with transcription/report status."""
    result = await db.execute(
        select(Document)
        .options(
            selectinload(Document.transcription),
            selectinload(Document.report),
        )
        .where(Document.id == document_id, Document.deleted_at.is_(None))
    )
    document = result.scalar_one_or_none()
    if document is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found")

    await _require_workspace_member(
        db,
        user_id=user.id,
        workspace_id=document.workspace_id,
    )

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
    )
