"""Bootstrap platform admins from ADMIN_EMAILS (+ optional ADMIN_PASSWORD)."""

from __future__ import annotations

import logging
import secrets
import string
from datetime import UTC, datetime

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from admin_api.models import User
from admin_api.security import hash_password

logger = logging.getLogger("admin-api")


async def _allocate_login(db: AsyncSession) -> str:
    """Allocate a unique short login for a bootstrapped admin."""
    alphabet = string.ascii_lowercase + string.digits
    for _ in range(24):
        candidate = "adm" + "".join(secrets.choice(alphabet) for _ in range(8))
        existing = await db.execute(select(User.id).where(User.login == candidate))
        if existing.scalar_one_or_none() is None:
            return candidate
    msg = "failed to allocate admin login"
    raise RuntimeError(msg)


async def bootstrap_admin_emails(
    session_factory: async_sessionmaker[AsyncSession],
    emails: list[str],
    password: str = "",
) -> None:
    """Promote or create platform admins listed in ADMIN_EMAILS.

    If ``password`` is set and the user is missing, create the account.
    Existing users are only promoted to platform admin — their password
    is never overwritten by bootstrap.
    """
    if not emails:
        return
    pwd = password.strip()
    async with session_factory() as db:
        result = await db.execute(select(User).where(User.email.in_(emails)))
        by_email = {u.email.lower(): u for u in result.scalars().all()}

        for email in emails:
            user = by_email.get(email)
            if user is None:
                if not pwd:
                    logger.warning(
                        "admin_email_not_found email=%s "
                        "(set ADMIN_PASSWORD to auto-create)",
                        email,
                    )
                    continue
                login = await _allocate_login(db)
                user = User(
                    login=login,
                    email=email,
                    name="Admin",
                    surname=None,
                    status="active",
                    password_hash=hash_password(pwd),
                    avatar_url="",
                    is_active=True,
                    is_platform_admin=True,
                    plan_id=1,
                    marketing_opt_in=False,
                    terms_accepted_at=datetime.now(UTC),
                )
                db.add(user)
                logger.info("created_platform_admin email=%s login=%s", email, login)
                continue

            changed = False
            if not user.is_platform_admin:
                user.is_platform_admin = True
                changed = True
            if not user.is_active:
                user.is_active = True
                changed = True
            if changed:
                logger.info(
                    "promoted_platform_admin email=%s id=%s",
                    user.email,
                    user.id,
                )

        await db.commit()
