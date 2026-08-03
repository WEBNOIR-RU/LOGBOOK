"""Workspace tables: workspaces, members, folders, folder_members."""

from __future__ import annotations

from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import DateTime, ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from core_api.db import Base

if TYPE_CHECKING:
    from core_api.models.auth import User
    from core_api.models.calendar import CalendarEvent
    from core_api.models.content import Document
    from core_api.models.org import Company


class Workspace(Base):
    """Workspace belonging to a company."""

    __tablename__ = "workspaces"
    __table_args__ = (
        UniqueConstraint("company_id", "slug", name="uq_workspace_company_slug"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    owner_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    slug: Mapped[str] = mapped_column(String(128), nullable=False)
    company_id: Mapped[int] = mapped_column(
        ForeignKey("companies.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)

    company: Mapped[Company] = relationship(back_populates="workspaces")
    members: Mapped[list[WorkspaceMember]] = relationship(back_populates="workspace")
    folders: Mapped[list[Folder]] = relationship(back_populates="workspace")
    documents: Mapped[list[Document]] = relationship(back_populates="workspace")
    calendar_events: Mapped[list[CalendarEvent]] = relationship(
        back_populates="workspace",
    )


class WorkspaceMember(Base):
    """User membership in a workspace (composite PK)."""

    __tablename__ = "workspace_members"

    workspace_id: Mapped[int] = mapped_column(
        ForeignKey("workspaces.id", ondelete="CASCADE"),
        primary_key=True,
    )
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        primary_key=True,
    )
    role_id: Mapped[int] = mapped_column(
        ForeignKey("roles.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )

    workspace: Mapped[Workspace] = relationship(back_populates="members")


class Folder(Base):
    """Folder inside a workspace."""

    __tablename__ = "folders"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    workspace_id: Mapped[int] = mapped_column(
        ForeignKey("workspaces.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    owner_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    subtitle: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    color_key: Mapped[str] = mapped_column(String(32), nullable=False, default="blue")
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)

    workspace: Mapped[Workspace] = relationship(back_populates="folders")
    owner: Mapped[User] = relationship(foreign_keys=[owner_id])
    documents: Mapped[list[Document]] = relationship(back_populates="folder")
    members: Mapped[list[FolderMember]] = relationship(
        back_populates="folder",
        cascade="all, delete-orphan",
    )


class FolderMember(Base):
    """User membership in a folder (composite PK)."""

    __tablename__ = "folder_members"

    folder_id: Mapped[int] = mapped_column(
        ForeignKey("folders.id", ondelete="CASCADE"),
        primary_key=True,
    )
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        primary_key=True,
        index=True,
    )
    role_id: Mapped[int] = mapped_column(
        ForeignKey("roles.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    joined_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
    )

    folder: Mapped[Folder] = relationship(back_populates="members")
    user: Mapped[User] = relationship()
