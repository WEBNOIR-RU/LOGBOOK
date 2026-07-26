"""Expand plans catalogue and seed Meeting-Intelligence-style limits.

Revision ID: 20260726_0033
Revises: 20260724_0032
Create Date: 2026-07-26
"""

from __future__ import annotations

import json
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "20260726_0033"
down_revision: str | None = "20260724_0032"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

UNLIMITED = 100_000

# plan_id → marketing + pricing snapshot
PLAN_META: dict[int, dict[str, object]] = {
    1: {
        "title": "Free",
        "price_rub_month": 0,
        "description": "Демо-тариф: знакомство с сервисом и виральный охват.",
        "sort_order": 10,
        "is_public": True,
        "badge": None,
        "features": [
            "Базовая транскрибация",
            "Стандартное AI-резюме и список задач",
            "Экспорт TXT / PDF",
        ],
    },
    2: {
        "title": "Старт",
        "price_rub_month": 990,
        "description": "Персональный тариф для фрилансеров и менеджеров проектов.",
        "sort_order": 20,
        "is_public": True,
        "badge": None,
        "features": [
            "Всё из Free",
            "Кастомные шаблоны саммари",
            "Экспорт в Telegram и Google Docs",
            "Поиск по тексту встреч",
        ],
    },
    3: {
        "title": "Профи",
        "price_rub_month": 1990,
        "description": "Командный тариф: общий workspace и расширенная AI-аналитика.",
        "sort_order": 30,
        "is_public": True,
        "badge": "best_seller",
        "features": [
            "Всё из Старт",
            "Командный workspace",
            "Кастомные AI-промпты по встрече",
            "Анализ долей речи спикеров",
            "Бессрочное хранение",
        ],
    },
    4: {
        "title": "Бизнес",
        "price_rub_month": 3990,
        "description": "Корпоративный тариф с повышенными лимитами и приоритетной поддержкой.",
        "sort_order": 40,
        "is_public": True,
        "badge": None,
        "features": [
            "Всё из Профи",
            "Оплата по счёту для юрлиц",
            "Приоритетная поддержка",
            "Расширенные интеграции (скоро)",
        ],
    },
    5: {
        "title": "Владелец",
        "price_rub_month": 0,
        "description": "Внутренний тариф владельца платформы.",
        "sort_order": 100,
        "is_public": False,
        "badge": None,
        "features": ["Полный доступ"],
    },
}

# plan_id → limit_key → value
PLAN_LIMITS: dict[int, dict[str, int]] = {
    1: {
        "max_audio_hours_month": 3,
        "max_documents_per_folder": 3,
        "max_chat_requests_month": 30,
        "max_folder_chat_requests_month": 10,
        "max_meeting_duration_minutes": 45,
        "retention_days": 14,
        "allow_team_company": 0,
    },
    2: {
        "max_audio_hours_month": 25,
        "max_documents_per_folder": 5,
        "max_chat_requests_month": 200,
        "max_folder_chat_requests_month": 50,
        "max_meeting_duration_minutes": UNLIMITED,
        "retention_days": 180,
        "allow_team_company": 0,
    },
    3: {
        "max_audio_hours_month": UNLIMITED,
        "max_documents_per_folder": UNLIMITED,
        "max_chat_requests_month": UNLIMITED,
        "max_folder_chat_requests_month": UNLIMITED,
        "max_meeting_duration_minutes": UNLIMITED,
        "retention_days": 0,
        "allow_team_company": 1,
    },
    4: {
        "max_audio_hours_month": UNLIMITED,
        "max_documents_per_folder": UNLIMITED,
        "max_chat_requests_month": UNLIMITED,
        "max_folder_chat_requests_month": UNLIMITED,
        "max_meeting_duration_minutes": UNLIMITED,
        "retention_days": 0,
        "allow_team_company": 1,
    },
    5: {
        "max_audio_hours_month": UNLIMITED,
        "max_documents_per_folder": UNLIMITED,
        "max_chat_requests_month": UNLIMITED,
        "max_folder_chat_requests_month": UNLIMITED,
        "max_meeting_duration_minutes": UNLIMITED,
        "retention_days": 0,
        "allow_team_company": 1,
    },
}


def upgrade() -> None:
    op.add_column(
        "plans",
        sa.Column("description", sa.Text(), nullable=False, server_default=""),
    )
    op.add_column(
        "plans",
        sa.Column("sort_order", sa.Integer(), nullable=False, server_default="0"),
    )
    op.add_column(
        "plans",
        sa.Column("is_public", sa.Boolean(), nullable=False, server_default=sa.true()),
    )
    op.add_column(
        "plans",
        sa.Column("badge", sa.String(length=64), nullable=True),
    )
    op.add_column(
        "plans",
        sa.Column(
            "features",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'[]'::jsonb"),
        ),
    )

    conn = op.get_bind()
    for plan_id, meta in PLAN_META.items():
        conn.execute(
            sa.text(
                """
                UPDATE plans
                SET title = :title,
                    price_rub_month = :price,
                    description = :description,
                    sort_order = :sort_order,
                    is_public = :is_public,
                    badge = :badge,
                    features = CAST(:features AS jsonb)
                WHERE id = :plan_id
                """
            ),
            {
                "plan_id": plan_id,
                "title": meta["title"],
                "price": meta["price_rub_month"],
                "description": meta["description"],
                "sort_order": meta["sort_order"],
                "is_public": meta["is_public"],
                "badge": meta["badge"],
                "features": json.dumps(meta["features"], ensure_ascii=False),
            },
        )

    for plan_id, limits in PLAN_LIMITS.items():
        for key, value in limits.items():
            conn.execute(
                sa.text(
                    """
                    INSERT INTO plan_limits (plan_id, limit_key, limit_value)
                    VALUES (:plan_id, :limit_key, :limit_value)
                    ON CONFLICT (plan_id, limit_key)
                    DO UPDATE SET limit_value = EXCLUDED.limit_value
                    """
                ),
                {
                    "plan_id": plan_id,
                    "limit_key": key,
                    "limit_value": value,
                },
            )

    op.alter_column("plans", "description", server_default=None)
    op.alter_column("plans", "sort_order", server_default=None)
    op.alter_column("plans", "is_public", server_default=None)
    op.alter_column("plans", "features", server_default=None)


def downgrade() -> None:
    conn = op.get_bind()
    for key in (
        "max_meeting_duration_minutes",
        "retention_days",
        "allow_team_company",
    ):
        conn.execute(
            sa.text("DELETE FROM plan_limits WHERE limit_key = :key"),
            {"key": key},
        )

    op.drop_column("plans", "features")
    op.drop_column("plans", "badge")
    op.drop_column("plans", "is_public")
    op.drop_column("plans", "sort_order")
    op.drop_column("plans", "description")
