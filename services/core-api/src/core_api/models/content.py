"""Content tables: documents, assets, transcriptions, reports, report_types."""

from __future__ import annotations

from datetime import datetime
from typing import TYPE_CHECKING, Any

from sqlalchemy import (
    BigInteger,
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from core_api.db import Base

if TYPE_CHECKING:
    from core_api.models.workspace import Folder, Workspace


class ReportType(Base):
    """Report template (global when company_id is NULL)."""

    __tablename__ = "report_types"
    __table_args__ = (UniqueConstraint("slug", name="uq_report_types_slug"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    slug: Mapped[str] = mapped_column(String(64), nullable=False)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    system_prompt: Mapped[str] = mapped_column(Text, nullable=False)
    template_options: Mapped[dict[str, Any]] = mapped_column(
        JSONB,
        nullable=False,
        default=dict,
    )
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    company_id: Mapped[int | None] = mapped_column(
        ForeignKey("companies.id", ondelete="CASCADE"),
        nullable=True,
        index=True,
    )


class Document(Base):
    """Meeting / document entity inside a workspace."""

    __tablename__ = "documents"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    creator_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    workspace_id: Mapped[int] = mapped_column(
        ForeignKey("workspaces.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    title: Mapped[str] = mapped_column(String(512), nullable=False)
    raw_audio_url: Mapped[str | None] = mapped_column(String(2048), nullable=True)
    status: Mapped[str] = mapped_column(String(64), nullable=False, default="draft")
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    folder_id: Mapped[int | None] = mapped_column(
        ForeignKey(
            "folders.id",
            ondelete="SET NULL",
            name="fk_documents_folder_id_folders",
        ),
        nullable=True,
        index=True,
    )
    report_type_id: Mapped[int | None] = mapped_column(
        ForeignKey(
            "report_types.id",
            ondelete="SET NULL",
            name="fk_documents_report_type_id_report_types",
        ),
        nullable=True,
        index=True,
    )
    updated_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)

    workspace: Mapped[Workspace] = relationship(back_populates="documents")
    folder: Mapped[Folder | None] = relationship(back_populates="documents")
    assets: Mapped[list[DocumentAsset]] = relationship(back_populates="document")
    transcription: Mapped[Transcription | None] = relationship(
        back_populates="document",
        uselist=False,
    )
    report: Mapped[Report | None] = relationship(
        back_populates="document",
        uselist=False,
    )


class DocumentAsset(Base):
    """Binary asset metadata (bytes live outside Postgres)."""

    __tablename__ = "document_assets"
    __table_args__ = (
        UniqueConstraint("storage_key", name="uq_document_assets_storage_key"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    document_id: Mapped[int] = mapped_column(
        ForeignKey("documents.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    storage_key: Mapped[str] = mapped_column(String(512), nullable=False)
    original_filename: Mapped[str] = mapped_column(String(512), nullable=False)
    content_type: Mapped[str] = mapped_column(String(128), nullable=False)
    size_bytes: Mapped[int] = mapped_column(BigInteger, nullable=False)
    sha256: Mapped[str | None] = mapped_column(String(64), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)

    document: Mapped[Document] = relationship(back_populates="assets")


class Transcription(Base):
    """ASR result — one per document."""

    __tablename__ = "transcriptions"
    __table_args__ = (
        UniqueConstraint("document_id", name="uq_transcriptions_document_id"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    document_id: Mapped[int] = mapped_column(
        ForeignKey("documents.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
    )
    asset_id: Mapped[int | None] = mapped_column(
        ForeignKey("document_assets.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    text: Mapped[str | None] = mapped_column(Text, nullable=True)
    language: Mapped[str | None] = mapped_column(String(8), nullable=True)
    asr_elapsed: Mapped[float | None] = mapped_column(Float, nullable=True)
    asr_chunks: Mapped[int | None] = mapped_column(Integer, nullable=True)
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="pending")
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    duration_seconds: Mapped[int | None] = mapped_column(Integer, nullable=True)

    document: Mapped[Document] = relationship(back_populates="transcription")


class Report(Base):
    """LLM report — one per document."""

    __tablename__ = "reports"
    __table_args__ = (UniqueConstraint("document_id", name="uq_reports_document_id"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    document_id: Mapped[int] = mapped_column(
        ForeignKey("documents.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
    )
    report_type_id: Mapped[int | None] = mapped_column(
        ForeignKey("report_types.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="pending")
    sections: Mapped[dict[str, Any]] = mapped_column(
        JSONB,
        nullable=False,
        default=dict,
    )
    content_markdown: Mapped[str | None] = mapped_column(Text, nullable=True)
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    selected_sections: Mapped[list[Any]] = mapped_column(
        JSONB,
        nullable=False,
        default=list,
    )

    document: Mapped[Document] = relationship(back_populates="report")
