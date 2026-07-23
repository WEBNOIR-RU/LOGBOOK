"""Backup management routes for platform admins."""

from __future__ import annotations

from pathlib import Path
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from admin_api.audit import write_audit
from admin_api.backup_store import (
    BackupSettings,
    apply_retention,
    delete_file,
    ensure_dirs,
    list_dir_files,
    load_settings,
    next_run_iso,
    pg_dump_available,
    run_backup,
    save_settings,
)
from admin_api.db import get_db
from admin_api.deps import get_current_admin
from admin_api.models import User
from admin_api.schemas import (
    BackupFileItem,
    BackupOverviewResponse,
    BackupRunResponse,
    BackupSettingsModel,
    BackupSettingsUpdate,
)
from admin_api.settings import Settings, get_settings

router = APIRouter(prefix="/backups", tags=["backups"])


def _root(settings: Settings) -> Path:
    return Path(settings.backup_dir)


@router.get("", response_model=BackupOverviewResponse)
async def backups_overview(
    _admin: Annotated[User, Depends(get_current_admin)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> BackupOverviewResponse:
    """Return backup settings, files, and logs."""
    root = _root(settings)
    _, files_dir, logs_dir = ensure_dirs(root)
    cfg = load_settings(root)
    files = [BackupFileItem(**item) for item in list_dir_files(files_dir)]
    logs = [BackupFileItem(**item) for item in list_dir_files(logs_dir)]
    total = sum(f.size_bytes for f in files) + sum(f.size_bytes for f in logs)
    return BackupOverviewResponse(
        settings=BackupSettingsModel(**cfg.to_dict()),
        next_run_at=next_run_iso(cfg),
        backup_dir=str(root),
        pg_dump_available=pg_dump_available(),
        files=files,
        logs=logs,
        total_size_bytes=total,
    )


@router.put("/settings", response_model=BackupSettingsModel)
async def update_backup_settings(
    body: BackupSettingsUpdate,
    request: Request,
    db: Annotated[AsyncSession, Depends(get_db)],
    admin: Annotated[User, Depends(get_current_admin)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> BackupSettingsModel:
    """Update schedule / retention preferences."""
    admin_id = admin.id
    root = _root(settings)
    cfg = load_settings(root)
    data = body.model_dump(exclude_unset=True)
    merged = cfg.to_dict()
    merged.update(data)
    updated = save_settings(root, BackupSettings.from_dict(merged))
    await write_audit(
        db,
        user_id=admin_id,
        action="backup.settings",
        params=str(data),
        ip_address=request.client.host if request.client else None,
    )
    await db.commit()
    return BackupSettingsModel(**updated.to_dict())


@router.post("/run", response_model=BackupRunResponse)
async def run_backup_now(
    request: Request,
    db: Annotated[AsyncSession, Depends(get_db)],
    admin: Annotated[User, Depends(get_current_admin)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> BackupRunResponse:
    """Trigger an immediate backup."""
    admin_id = admin.id
    root = _root(settings)
    media = Path(settings.media_root) if settings.media_root else None
    try:
        result = await run_backup(
            root=root,
            database_url=settings.database_url,
            media_root=media,
        )
    except Exception as exc:  # noqa: BLE001
        await write_audit(
            db,
            user_id=admin_id,
            action="backup.run",
            error=str(exc),
            ip_address=request.client.host if request.client else None,
        )
        await db.commit()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc

    await write_audit(
        db,
        user_id=admin_id,
        action="backup.run",
        params=str(result.get("created")),
        rows_affected=len(result.get("created") or []),
        ip_address=request.client.host if request.client else None,
    )
    await db.commit()
    return BackupRunResponse(**result)


@router.post("/cleanup")
async def cleanup_backups(
    request: Request,
    db: Annotated[AsyncSession, Depends(get_db)],
    admin: Annotated[User, Depends(get_current_admin)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, int]:
    """Apply retention policy now."""
    admin_id = admin.id
    root = _root(settings)
    cfg = load_settings(root)
    result = apply_retention(root, cfg)
    await write_audit(
        db,
        user_id=admin_id,
        action="backup.cleanup",
        params=str(result),
        ip_address=request.client.host if request.client else None,
    )
    await db.commit()
    return result


@router.delete("/files/{name}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_backup_file(
    name: str,
    request: Request,
    db: Annotated[AsyncSession, Depends(get_db)],
    admin: Annotated[User, Depends(get_current_admin)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> None:
    """Delete one backup artifact."""
    admin_id = admin.id
    root = _root(settings)
    _, files_dir, _ = ensure_dirs(root)
    try:
        delete_file(files_dir, name)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc
    except FileNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Файл не найден",
        ) from exc
    await write_audit(
        db,
        user_id=admin_id,
        action="backup.delete_file",
        params=name,
        ip_address=request.client.host if request.client else None,
    )
    await db.commit()


@router.delete("/logs/{name}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_backup_log(
    name: str,
    request: Request,
    db: Annotated[AsyncSession, Depends(get_db)],
    admin: Annotated[User, Depends(get_current_admin)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> None:
    """Delete one backup log file."""
    admin_id = admin.id
    root = _root(settings)
    _, _, logs_dir = ensure_dirs(root)
    try:
        delete_file(logs_dir, name)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc
    except FileNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Файл не найден",
        ) from exc
    await write_audit(
        db,
        user_id=admin_id,
        action="backup.delete_log",
        params=name,
        ip_address=request.client.host if request.client else None,
    )
    await db.commit()


@router.get("/logs/{name}/tail")
async def tail_backup_log(
    name: str,
    _admin: Annotated[User, Depends(get_current_admin)],
    settings: Annotated[Settings, Depends(get_settings)],
    lines: int = 200,
) -> dict[str, str]:
    """Return the last N lines of a log file."""
    root = _root(settings)
    _, _, logs_dir = ensure_dirs(root)
    try:
        from admin_api.backup_store import safe_name

        safe = safe_name(name)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc
    path = (logs_dir / safe).resolve()
    if path.parent != logs_dir.resolve() or not path.is_file():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Файл не найден",
        )
    text = path.read_text(encoding="utf-8", errors="replace")
    chunk = "\n".join(text.splitlines()[-max(1, min(lines, 2000)) :])
    return {"name": safe, "content": chunk}
