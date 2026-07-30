"""ORM models package for core-api domain tables."""

from core_api.models.admin import AdminAuditLog, AdminSavedQuery, AdminSession
from core_api.models.announcements import (
    AnnouncementDelivery,
    AnnouncementDismissal,
    WorkspaceAnnouncement,
)
from core_api.models.auth import (
    AlembicVersion,
    EmailChangeChallenge,
    OAuthLoginTicket,
    OAuthState,
    RegistrationChallenge,
    RegistrationConsumedJti,
    RevokedAccessJti,
    User,
    UserIdentity,
    UserSession,
)
from core_api.models.billing import Plan, PlanLimit, Role
from core_api.models.calendar import CalendarEvent
from core_api.models.chat import (
    ChatMessage,
    ChatReaction,
    ChatUsageEvent,
    ProductSurveyResponse,
)
from core_api.models.content import (
    Document,
    DocumentAsset,
    Report,
    ReportType,
    Transcription,
)
from core_api.models.notifications import Invite, Notification
from core_api.models.org import Company, CompanyMember, CompanySetting
from core_api.models.outbox import OutboxMessage
from core_api.models.push import PushSubscription
from core_api.models.user_prefs import UserPin
from core_api.models.workspace import (
    Folder,
    FolderMember,
    Workspace,
    WorkspaceMember,
)

__all__ = [
    "AdminAuditLog",
    "AdminSavedQuery",
    "AdminSession",
    "AlembicVersion",
    "AnnouncementDelivery",
    "AnnouncementDismissal",
    "CalendarEvent",
    "ChatMessage",
    "ChatReaction",
    "ChatUsageEvent",
    "ProductSurveyResponse",
    "Company",
    "CompanyMember",
    "CompanySetting",
    "Document",
    "DocumentAsset",
    "EmailChangeChallenge",
    "Folder",
    "FolderMember",
    "Invite",
    "Notification",
    "OAuthLoginTicket",
    "OAuthState",
    "OutboxMessage",
    "Plan",
    "PlanLimit",
    "PushSubscription",
    "RegistrationChallenge",
    "RegistrationConsumedJti",
    "Report",
    "ReportType",
    "RevokedAccessJti",
    "Role",
    "Transcription",
    "User",
    "UserIdentity",
    "UserPin",
    "UserSession",
    "Workspace",
    "WorkspaceAnnouncement",
    "WorkspaceMember",
]
