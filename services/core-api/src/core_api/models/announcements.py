"""Workspace announcements and related tables."""

from __future__ import annotations

from datetime import datetime
from typing import Any

from sqlalchemy import (
    Boolean,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from core_api.db import Base


class WorkspaceAnnouncement(Base):
    """Global banner / multi-channel broadcast content."""

    __tablename__ = "workspace_announcements"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    body: Mapped[str] = mapped_column(Text, nullable=False)
    severity: Mapped[str] = mapped_column(String(16), nullable=False, default="info")
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    deliver_banner: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    deliver_inbox: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    deliver_email: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    deliver_telegram: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False
    )
    broadcast_status: Mapped[str] = mapped_column(
        String(16), nullable=False, default="draft"
    )
    broadcast_started_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    broadcast_finished_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    broadcast_stats: Mapped[dict[str, Any]] = mapped_column(
        JSONB, nullable=False, default=dict
    )
    created_by_admin_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False
    )


class AnnouncementDismissal(Base):
    """Per-user dismiss of a workspace announcement."""

    __tablename__ = "announcement_dismissals"
    __table_args__ = (
        UniqueConstraint(
            "user_id",
            "announcement_id",
            name="uq_announcement_dismissals_user_announcement",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    announcement_id: Mapped[int] = mapped_column(
        ForeignKey("workspace_announcements.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    dismissed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
    )


class AnnouncementDelivery(Base):
    """Deduped per-user channel delivery for a broadcast announcement."""

    __tablename__ = "announcement_deliveries"
    __table_args__ = (
        UniqueConstraint(
            "announcement_id",
            "user_id",
            "channel",
            name="uq_announcement_deliveries_announcement_user_channel",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    announcement_id: Mapped[int] = mapped_column(
        ForeignKey("workspace_announcements.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    channel: Mapped[str] = mapped_column(String(16), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False
    )
