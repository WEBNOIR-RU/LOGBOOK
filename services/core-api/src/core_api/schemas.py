"""Pydantic request/response schemas."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator


class LoginRequest(BaseModel):
    """Login credentials."""

    email: EmailStr
    password: str = Field(min_length=1, max_length=256)


class TokenPair(BaseModel):
    """Access + refresh tokens."""

    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    session_id: int | None = None


class SessionItem(BaseModel):
    """Active device session for the current user."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    device_label: str
    ip_address: str | None
    created_at: datetime
    last_active: datetime
    is_current: bool


class RefreshRequest(BaseModel):
    """Refresh token body (optional when HttpOnly cookie is present)."""

    refresh_token: str | None = None


class LogoutRequest(BaseModel):
    """Optional access JTI + refresh token to invalidate."""

    refresh_token: str | None = None
    access_token: str | None = None


class RegisterStartRequest(BaseModel):
    """Start email registration: store password and send OTP."""

    email: EmailStr
    password: str = Field(min_length=8, max_length=256)


class RegisterStartResponse(BaseModel):
    """OTP challenge acknowledgement."""

    email: str
    expires_in_seconds: int
    message: str = "Verification code sent"
    # Plain OTP outside production (email still sent when SMTP is configured).
    dev_code: str | None = None


class RegisterVerifyRequest(BaseModel):
    """Confirm email OTP and create the user account."""

    email: EmailStr
    code: str = Field(min_length=4, max_length=10)


class RegisterResendRequest(BaseModel):
    """Resend OTP for an existing registration challenge."""

    email: EmailStr


class MeResponse(BaseModel):
    """Current user profile."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    login: str
    email: str
    name: str | None
    surname: str | None
    status: str
    avatar_url: str
    is_active: bool
    plan_id: int
    marketing_opt_in: bool


class UsageResponse(BaseModel):
    """Plan usage meters for the current user (current UTC month)."""

    plan_id: int
    plan_slug: str
    plan_title: str
    used_audio_seconds: int
    limit_audio_seconds: int
    document_count: int
    limits: dict[str, int]
    used_chat_requests: int = 0
    limit_chat_requests: int = 0
    period_start: datetime | None = None
    period_end: datetime | None = None
    plan_period_end_at: datetime | None = None
    plan_expiring_soon: bool = False


class VkStartRequest(BaseModel):
    """Start VK ID OAuth (login, register, or link)."""

    mode: Literal["login", "register", "link"] = "login"


class VkStartResponse(BaseModel):
    """Authorize URL for browser redirect to VK ID."""

    authorize_url: str


class VkExchangeRequest(BaseModel):
    """One-time ticket from VK callback → JWT pair."""

    ticket: str = Field(min_length=16, max_length=128)


class IdentityOut(BaseModel):
    """Linked external identity."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    provider: str
    provider_user_id: str
    email: str | None
    created_at: datetime


class TelegramLinkStartResponse(BaseModel):
    """Deep-link for binding Telegram in the bot."""

    deep_link: str
    bot_username: str
    expires_in_seconds: int


class TelegramConfirmRequest(BaseModel):
    """Bot confirms a pending link token with Telegram user data."""

    token: str = Field(min_length=8, max_length=128)
    telegram_user_id: str = Field(min_length=1, max_length=64)
    telegram_username: str | None = Field(default=None, max_length=64)
    chat_id: int | None = None


class TelegramSessionRequest(BaseModel):
    """Bot asks for JWT session for an already-linked Telegram user."""

    telegram_user_id: str = Field(min_length=1, max_length=64)


class TelegramSessionResponse(BaseModel):
    """JWT pair issued for a linked Telegram identity."""

    access_token: str
    refresh_token: str
    session_id: int
    user_id: int
    email: str
    handle: str


class UpdateProfileRequest(BaseModel):
    """Update display name fields."""

    name: str = Field(min_length=1, max_length=120)
    surname: str = Field(min_length=1, max_length=120)


class EmailChangeStartRequest(BaseModel):
    """Request OTP for a new email address."""

    email: EmailStr


class EmailChangeVerifyRequest(BaseModel):
    """Confirm OTP and apply the new email."""

    email: EmailStr
    code: str = Field(min_length=4, max_length=10)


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


class FolderMemberOut(BaseModel):
    """Folder member list item."""

    id: int
    login: str
    email: str
    name: str
    role: Literal["owner", "member"]
    avatar_url: str


class FolderOut(BaseModel):
    """Folder list item with sharing metadata."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    workspace_id: int
    title: str
    subtitle: str = ""
    color_key: str
    sort_order: int
    created_at: datetime
    owner_id: int
    owner_name: str
    visibility: Literal["private", "shared"]
    origin: Literal["owned", "invited"]
    member_count: int
    members: list[FolderMemberOut] = Field(default_factory=list)
    pinned: bool = False


class PinUpdate(BaseModel):
    """Toggle pin state for the current user."""

    pinned: bool


class DocumentMove(BaseModel):
    """Move and/or rename a document.

    Omit ``folder_id`` to leave the folder unchanged. Send ``folder_id: null``
    to move the document to workspace root. Omit ``title`` to leave it as-is.
    """

    folder_id: int | None = None
    title: str | None = Field(default=None, min_length=1, max_length=512)

    @field_validator("title")
    @classmethod
    def title_no_control_chars(cls, value: str | None) -> str | None:
        """Reject empty titles and ASCII control characters (except space)."""
        if value is None:
            return None
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("title: пустое название")
        if any(ord(ch) < 32 for ch in cleaned):
            raise ValueError("title: недопустимые управляющие символы")
        return cleaned


class FolderCreate(BaseModel):
    """Create a folder in a workspace."""

    title: str = Field(min_length=1, max_length=255)
    subtitle: str = Field(default="", max_length=255)
    color_key: str = Field(default="blue", min_length=1, max_length=32)
    sort_order: int = 0

    @field_validator("title")
    @classmethod
    def title_strip(cls, value: str) -> str:
        """Strip and reject empty titles."""
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("title: пустое название")
        if any(ord(ch) < 32 for ch in cleaned):
            raise ValueError("title: недопустимые управляющие символы")
        return cleaned

    @field_validator("subtitle")
    @classmethod
    def subtitle_strip(cls, value: str) -> str:
        """Normalize optional subtitle."""
        return value.strip()

    @field_validator("color_key")
    @classmethod
    def color_key_strip(cls, value: str) -> str:
        """Normalize cover/color key."""
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("color_key: пустое значение")
        return cleaned


class FolderUpdate(BaseModel):
    """Partial update for folder title, subtitle, and cover key.

    Omit a field to leave it unchanged. At least one field is required.
    """

    title: str | None = Field(default=None, min_length=1, max_length=255)
    subtitle: str | None = Field(default=None, max_length=255)
    color_key: str | None = Field(default=None, min_length=1, max_length=32)

    @field_validator("title")
    @classmethod
    def title_no_control_chars(cls, value: str | None) -> str | None:
        """Reject empty titles and ASCII control characters."""
        if value is None:
            return None
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("title: пустое название")
        if any(ord(ch) < 32 for ch in cleaned):
            raise ValueError("title: недопустимые управляющие символы")
        return cleaned

    @field_validator("subtitle")
    @classmethod
    def subtitle_strip(cls, value: str | None) -> str | None:
        """Normalize optional subtitle (empty clears custom caption)."""
        if value is None:
            return None
        return value.strip()

    @field_validator("color_key")
    @classmethod
    def color_key_strip(cls, value: str | None) -> str | None:
        """Normalize cover/color key."""
        if value is None:
            return None
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("color_key: пустое значение")
        return cleaned


class FolderMemberAdd(BaseModel):
    """Add a user to a folder."""

    user_id: int


class UserSearchHit(BaseModel):
    """Public user card for invite search."""

    id: int
    login: str
    email: str
    name: str | None
    surname: str | None
    avatar_url: str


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
    has_report: bool = False
    asset_count: int = 0
    pinned: bool = False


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
    pinned: bool = False


CalendarEventScope = Literal["personal", "company"]


class CalendarEventCreate(BaseModel):
    """Create a calendar event."""

    scope: CalendarEventScope
    title: str = Field(min_length=1, max_length=512)
    description: str | None = None
    starts_at: datetime
    ends_at: datetime
    status: str = Field(default="Запланировано", min_length=1, max_length=64)


class CalendarEventUpdate(BaseModel):
    """Partial update for a calendar event."""

    scope: CalendarEventScope | None = None
    title: str | None = Field(default=None, min_length=1, max_length=512)
    description: str | None = None
    starts_at: datetime | None = None
    ends_at: datetime | None = None
    status: str | None = Field(default=None, min_length=1, max_length=64)


class CalendarEventOut(BaseModel):
    """Calendar event response."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    workspace_id: int
    creator_id: int | None
    scope: CalendarEventScope
    title: str
    description: str | None
    starts_at: datetime
    ends_at: datetime
    status: str
    created_at: datetime
    updated_at: datetime


class InviteCreate(BaseModel):
    """Create a pending invite by target user id."""

    user_id: int


class InviteOut(BaseModel):
    """Invite row returned after create."""

    id: int
    kind: Literal["folder", "company"]
    status: Literal["pending", "accepted", "declined", "cancelled"]
    folder_id: int | None = None
    company_id: int | None = None
    inviter_id: int
    invitee_id: int
    created_at: datetime


class NotificationOut(BaseModel):
    """In-app notification for the current user."""

    id: int
    kind: Literal[
        "folder_invite",
        "company_invite",
        "folder_invite_accepted",
        "system",
        "update",
        "news",
        "share",
    ]
    title: str
    body: str
    invite_id: int | None
    payload: dict[str, Any] = Field(default_factory=dict)
    is_read: bool
    created_at: datetime
    invite_status: Literal["pending", "accepted", "declined", "cancelled"] | None = None


class PendingInviteCountOut(BaseModel):
    """Outgoing pending invite count for a company owner."""

    count: int


CompanyRoleSlug = Literal["owner", "admin", "member"]


class CompanyCreate(BaseModel):
    """Create a team company."""

    name: str = Field(min_length=2, max_length=255)
    description: str | None = Field(default=None, max_length=2000)
    logo_url: str | None = Field(default=None, max_length=1024)


class CompanyUpdate(BaseModel):
    """Update team company metadata."""

    name: str | None = Field(default=None, min_length=2, max_length=255)
    description: str | None = Field(default=None, max_length=2000)
    logo_url: str | None = Field(default=None, max_length=1024)


class CompanyMeOut(BaseModel):
    """Team company summary for the current user."""

    id: int
    name: str
    description: str | None
    logo_url: str | None
    owner_id: int
    workspace_id: int
    member_count: int
    my_role: CompanyRoleSlug
    can_manage: bool


class CompanyMemberOut(BaseModel):
    """Company member list item."""

    id: int
    user_id: int
    login: str
    email: str
    name: str
    role: CompanyRoleSlug
    department: str | None = None
    avatar_url: str = ""
    joined_at: datetime


class CompanyMemberRoleUpdate(BaseModel):
    """Change a member role within a company."""

    role: Literal["admin", "member"]


class HealthResponse(BaseModel):
    """Health probe payload."""

    status: str
    service: str
    database: bool


class PushVapidPublicKeyResponse(BaseModel):
    """VAPID public key for browser push subscription."""

    public_key: str


class PushSubscriptionUpsert(BaseModel):
    """Register or refresh a browser push subscription."""

    endpoint: str
    p256dh: str
    auth: str


class PushSubscriptionDelete(BaseModel):
    """Remove a browser push subscription."""

    endpoint: str


class ChatHistoryItem(BaseModel):
    """One prior turn sent from the client for LLM context."""

    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=20_000)


class ChatCompleteRequest(BaseModel):
    """Ask the LLM about a document, folder, or calendar scope."""

    workspace_id: int
    scope_type: Literal["document", "folder", "calendar"]
    scope_id: int
    message: str = Field(min_length=1, max_length=8_000)
    history: list[ChatHistoryItem] = Field(default_factory=list)


class ChatMessageOut(BaseModel):
    """Persisted chat message."""

    id: int
    role: str
    content: str
    created_at: datetime
    reaction: Literal["up", "down"] | None = None


class ChatCompleteResponse(BaseModel):
    """User + assistant messages after a successful completion."""

    user_message: ChatMessageOut
    assistant_message: ChatMessageOut


class ChatHistoryResponse(BaseModel):
    """Recent messages for a chat scope."""

    messages: list[ChatMessageOut]


class ChatReactionUpdate(BaseModel):
    """Set or clear a thumbs reaction on an assistant message."""

    reaction: Literal["up", "down"] | None = None


class ChatReactionResponse(BaseModel):
    """Current reaction state for a message."""

    message_id: int
    reaction: Literal["up", "down"] | None = None


class ProductSurveySubmit(BaseModel):
    """Product quiz answers from Support."""

    survey_key: str = Field(default="product_v1", min_length=1, max_length=64)
    answers: dict[str, Any] = Field(default_factory=dict)


class ProductSurveySubmitResponse(BaseModel):
    """Ack for a stored survey response."""

    id: int
    survey_key: str
    created_at: datetime
