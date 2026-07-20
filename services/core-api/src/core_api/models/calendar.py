"""Calendar event tables."""

from __future__ import annotations

from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from core_api.db import Base

if TYPE_CHECKING:
    from core_api.models.workspace import Workspace


class CalendarEvent(Base):
    """Scheduled calendar event within a workspace (personal or company scope)."""

    __tablename__ = "calendar_events"
    __table_args__ = (
        CheckConstraint(
            "scope IN ('personal', 'company')",
            name="ck_calendar_events_scope",
        ),
        CheckConstraint(
            "ends_at >= starts_at",
            name="ck_calendar_events_ends_after_starts",
        ),
        Index(
            "ix_calendar_events_workspace_scope_starts",
            "workspace_id",
            "scope",
            "starts_at",
        ),
        Index("ix_calendar_events_workspace_starts", "workspace_id", "starts_at"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    workspace_id: Mapped[int] = mapped_column(
        ForeignKey("workspaces.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    creator_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    scope: Mapped[str] = mapped_column(String(16), nullable=False)
    title: Mapped[str] = mapped_column(String(512), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    starts_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
    )
    ends_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
    )
    status: Mapped[str] = mapped_column(
        String(64),
        nullable=False,
        default="Запланировано",
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
    )

    workspace: Mapped[Workspace] = relationship(back_populates="calendar_events")
