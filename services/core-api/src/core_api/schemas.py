"""Pydantic request/response schemas."""

from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field


class LoginRequest(BaseModel):
    """Login credentials."""

    email: EmailStr
    password: str = Field(min_length=1, max_length=256)


class TokenPair(BaseModel):
    """Access + refresh tokens."""

    access_token: str
    refresh_token: str
    token_type: str = "bearer"


class RefreshRequest(BaseModel):
    """Refresh token body."""

    refresh_token: str = Field(min_length=1)


class LogoutRequest(BaseModel):
    """Optional access JTI + refresh token to invalidate."""

    refresh_token: str | None = None
    access_token: str | None = None


class MeResponse(BaseModel):
    """Current user profile."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    email: str
    name: str | None
    surname: str | None
    status: str
    avatar_url: str
    is_active: bool
    plan_id: int
    marketing_opt_in: bool


class WorkspaceOut(BaseModel):
    """Workspace list item."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    slug: str
    company_id: int
    owner_id: int
    created_at: datetime
    updated_at: datetime


class FolderOut(BaseModel):
    """Folder list item."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    workspace_id: int
    title: str
    color_key: str
    sort_order: int
    created_at: datetime


class DocumentListItem(BaseModel):
    """Document list item (no soft-deleted)."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    workspace_id: int
    folder_id: int | None
    title: str
    status: str
    created_at: datetime
    updated_at: datetime
    report_type_id: int | None


class TranscriptionStatus(BaseModel):
    """Transcription status snapshot."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    status: str
    language: str | None = None
    duration_seconds: int | None = None
    error_message: str | None = None
    text: str | None = None


class ReportStatus(BaseModel):
    """Report status snapshot."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    status: str
    report_type_id: int | None = None
    content_markdown: str | None = None
    error_message: str | None = None


class DocumentDetail(BaseModel):
    """Document with transcription/report status."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    workspace_id: int
    folder_id: int | None
    title: str
    status: str
    created_at: datetime
    updated_at: datetime
    report_type_id: int | None
    creator_id: int | None
    transcription: TranscriptionStatus | None = None
    report: ReportStatus | None = None


class HealthResponse(BaseModel):
    """Health probe payload."""

    status: str
    service: str
    database: bool
