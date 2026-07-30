"""Interactive LLM chat routes."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from logbook_common.rate_limit import RateLimitExceeded, enforce_rate_limit
from sqlalchemy.ext.asyncio import AsyncSession

from core_api.auth.deps import get_current_user
from core_api.db import get_db
from core_api.models import User
from core_api.realtime import get_redis_for_rate_limit
from core_api.schemas import (
    ChatCompleteRequest,
    ChatCompleteResponse,
    ChatHistoryResponse,
    ChatMessageOut,
    ChatReactionResponse,
    ChatReactionUpdate,
)
from core_api.services import chat as chat_service
from core_api.settings import Settings, get_settings

router = APIRouter(prefix="/chat", tags=["chat"])


@router.post("/completions", response_model=ChatCompleteResponse)
async def chat_complete(
    body: ChatCompleteRequest,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> ChatCompleteResponse:
    """Generate an LLM reply for a scope and persist both turns."""
    redis = await get_redis_for_rate_limit()
    try:
        await enforce_rate_limit(
            key=f"chat:user:{user.id}",
            limit=settings.chat_rate_limit_per_user,
            window_seconds=settings.chat_rate_window_seconds,
            redis=redis,
            detail="Слишком много сообщений в чат. Подождите минуту.",
        )
        await enforce_rate_limit(
            key=f"chat:user-day:{user.id}",
            limit=settings.chat_daily_limit_per_user,
            window_seconds=86_400,
            redis=redis,
            detail="Дневной лимит сообщений в чат исчерпан.",
        )
    except RateLimitExceeded as exc:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=exc.detail,
        ) from exc
    result = await chat_service.complete_scope_chat(
        db,
        settings,
        user=user,
        workspace_id=body.workspace_id,
        scope_type=body.scope_type,
        scope_id=body.scope_id,
        message=body.message,
        history=[item.model_dump() for item in body.history],
    )
    return ChatCompleteResponse(
        user_message=ChatMessageOut.model_validate(result["user_message"]),
        assistant_message=ChatMessageOut.model_validate(result["assistant_message"]),
    )


@router.get("/history", response_model=ChatHistoryResponse)
async def chat_history(
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    workspace_id: Annotated[int, Query()],
    scope_type: Annotated[str, Query()],
    scope_id: Annotated[int, Query()],
) -> ChatHistoryResponse:
    """Load recent persisted chat messages for a scope."""
    rows = await chat_service.list_scope_history(
        db,
        user=user,
        workspace_id=workspace_id,
        scope_type=scope_type,
        scope_id=scope_id,
    )
    return ChatHistoryResponse(
        messages=[ChatMessageOut.model_validate(row) for row in rows],
    )


@router.delete("/history", status_code=status.HTTP_200_OK)
async def chat_history_clear(
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    workspace_id: Annotated[int, Query()],
    scope_type: Annotated[str, Query()],
    scope_id: Annotated[int, Query()],
) -> dict[str, int]:
    """Clear the current user's chat history for a scope."""
    deleted = await chat_service.clear_scope_history(
        db,
        user=user,
        workspace_id=workspace_id,
        scope_type=scope_type,
        scope_id=scope_id,
    )
    return {"deleted": deleted}


@router.put("/messages/{message_id}/reaction", response_model=ChatReactionResponse)
async def chat_reaction(
    message_id: int,
    body: ChatReactionUpdate,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> ChatReactionResponse:
    """Set or clear a thumbs up/down reaction on an assistant message."""
    result = await chat_service.set_message_reaction(
        db,
        user=user,
        message_id=message_id,
        value=body.reaction,
    )
    return ChatReactionResponse.model_validate(result)
