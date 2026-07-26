"""Billing / reference tables: plans, plan_limits, roles."""

from __future__ import annotations

from typing import Any

from sqlalchemy import Boolean, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from core_api.db import Base


class Plan(Base):
    """Subscription plan catalogue."""

    __tablename__ = "plans"
    __table_args__ = (UniqueConstraint("slug", name="uq_plans_slug"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    slug: Mapped[str] = mapped_column(String(64), nullable=False)
    price_rub_month: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    description: Mapped[str] = mapped_column(Text, nullable=False, default="")
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    is_public: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    badge: Mapped[str | None] = mapped_column(String(64), nullable=True)
    features: Mapped[list[Any]] = mapped_column(JSONB, nullable=False, default=list)

    limits: Mapped[list[PlanLimit]] = relationship(back_populates="plan")


class PlanLimit(Base):
    """Numeric limit keyed by plan."""

    __tablename__ = "plan_limits"
    __table_args__ = (
        UniqueConstraint("plan_id", "limit_key", name="uq_plan_limit_key"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    plan_id: Mapped[int] = mapped_column(
        ForeignKey("plans.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    limit_key: Mapped[str] = mapped_column(String(128), nullable=False)
    limit_value: Mapped[int] = mapped_column(Integer, nullable=False)

    plan: Mapped[Plan] = relationship(back_populates="limits")


class Role(Base):
    """Company / workspace membership role."""

    __tablename__ = "roles"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    title: Mapped[str] = mapped_column(String(64), nullable=False, unique=True)
