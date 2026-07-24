"""Product survey / quiz submission routes."""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from core_api.auth.deps import get_current_user
from core_api.db import get_db
from core_api.models import ProductSurveyResponse, User
from core_api.schemas import ProductSurveySubmit, ProductSurveySubmitResponse

router = APIRouter(prefix="/surveys", tags=["surveys"])


@router.post("/product", response_model=ProductSurveySubmitResponse)
async def submit_product_survey(
    body: ProductSurveySubmit,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> ProductSurveySubmitResponse:
    """Persist Support product quiz answers for admin review."""
    row = ProductSurveyResponse(
        user_id=user.id,
        survey_key=body.survey_key.strip() or "product_v1",
        answers=body.answers,
        created_at=datetime.now(UTC),
    )
    db.add(row)
    await db.commit()
    await db.refresh(row)
    return ProductSurveySubmitResponse(
        id=row.id,
        survey_key=row.survey_key,
        created_at=row.created_at,
    )
