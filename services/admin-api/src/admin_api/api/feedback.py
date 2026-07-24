"""Admin feedback: chat reactions and product surveys."""

from __future__ import annotations

from datetime import datetime
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, ConfigDict
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from admin_api.db import get_db
from admin_api.deps import get_current_admin
from admin_api.models import User

router = APIRouter(prefix="/feedback", tags=["feedback"])


class ReactionRow(BaseModel):
    """One chat reaction with message snippet."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    value: str
    created_at: datetime
    user_id: int
    user_email: str | None
    message_id: int
    message_preview: str
    scope_type: str
    scope_id: int
    workspace_id: int


class SurveyRow(BaseModel):
    """One product survey submission."""

    id: int
    user_id: int
    user_email: str | None
    survey_key: str
    answers: dict[str, Any]
    created_at: datetime


class FeedbackOverview(BaseModel):
    """Counts for the feedback dashboard."""

    reactions_total: int
    reactions_up: int
    reactions_down: int
    surveys_total: int


class FeedbackResponse(BaseModel):
    """Combined feedback payload for the admin UI."""

    overview: FeedbackOverview
    reactions: list[ReactionRow]
    surveys: list[SurveyRow]


@router.get("", response_model=FeedbackResponse)
async def feedback_list(
    db: Annotated[AsyncSession, Depends(get_db)],
    _admin: Annotated[User, Depends(get_current_admin)],
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
) -> FeedbackResponse:
    """List recent chat reactions and product survey answers."""
    overview_row = (
        (
            await db.execute(
                text(
                    """
                SELECT
                  (SELECT COUNT(*) FROM chat_reactions) AS reactions_total,
                  (
                    SELECT COUNT(*) FROM chat_reactions WHERE value = 'up'
                  ) AS reactions_up,
                  (
                    SELECT COUNT(*) FROM chat_reactions WHERE value = 'down'
                  ) AS reactions_down,
                  (
                    SELECT COUNT(*) FROM product_survey_responses
                  ) AS surveys_total
                """
                )
            )
        )
        .mappings()
        .one()
    )

    reaction_rows = (
        (
            await db.execute(
                text(
                    """
                SELECT
                  r.id,
                  r.value,
                  r.created_at,
                  r.user_id,
                  u.email AS user_email,
                  r.message_id,
                  LEFT(m.content, 240) AS message_preview,
                  m.scope_type,
                  m.scope_id,
                  m.workspace_id
                FROM chat_reactions r
                JOIN chat_messages m ON m.id = r.message_id
                LEFT JOIN users u ON u.id = r.user_id
                ORDER BY r.created_at DESC
                LIMIT :limit
                """
                ),
                {"limit": limit},
            )
        )
        .mappings()
        .all()
    )

    survey_rows = (
        (
            await db.execute(
                text(
                    """
                SELECT
                  s.id,
                  s.user_id,
                  u.email AS user_email,
                  s.survey_key,
                  s.answers,
                  s.created_at
                FROM product_survey_responses s
                LEFT JOIN users u ON u.id = s.user_id
                ORDER BY s.created_at DESC
                LIMIT :limit
                """
                ),
                {"limit": limit},
            )
        )
        .mappings()
        .all()
    )

    return FeedbackResponse(
        overview=FeedbackOverview(
            reactions_total=int(overview_row["reactions_total"] or 0),
            reactions_up=int(overview_row["reactions_up"] or 0),
            reactions_down=int(overview_row["reactions_down"] or 0),
            surveys_total=int(overview_row["surveys_total"] or 0),
        ),
        reactions=[ReactionRow.model_validate(dict(row)) for row in reaction_rows],
        surveys=[SurveyRow.model_validate(dict(row)) for row in survey_rows],
    )
