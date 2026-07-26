"""Filesystem backup store: config, files, logs, dump runner."""

from __future__ import annotations

import asyncio
import gzip
import json
import logging
import re
import shutil
import subprocess
from dataclasses import asdict, dataclass
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any
from urllib.parse import unquote, urlparse

logger = logging.getLogger("admin-api.backups")

_SAFE_NAME = re.compile(r"^[A-Za-z0-9._+-]+$")


@dataclass
class BackupSettings:
    """Persisted backup preferences (UI-editable)."""

    enabled: bool = False
    schedule_hour: int = 3
    schedule_minute: int = 0
    retention_days: int = 14
    include_database: bool = True
    # Whole MEDIA_ROOT tree (document audio + user avatars under avatars/).
    include_media: bool = False
    keep_logs_days: int = 30
    last_run_at: str | None = None
    last_run_status: str | None = None
    last_run_error: str | None = None

    def to_dict(self) -> dict[str, Any]:
        """Serialize to JSON-compatible dict."""
        return asdict(self)

    @classmethod
    def from_dict(cls, raw: dict[str, Any]) -> BackupSettings:
        """Load settings with defaults for missing keys."""
        base = cls()
        data = base.to_dict()
        data.update({k: v for k, v in raw.items() if k in data})
        data["schedule_hour"] = max(0, min(23, int(data["schedule_hour"])))
        data["schedule_minute"] = max(0, min(59, int(data["schedule_minute"])))
        data["retention_days"] = max(1, min(3650, int(data["retention_days"])))
        data["keep_logs_days"] = max(1, min(3650, int(data["keep_logs_days"])))
        return cls(**data)


def ensure_dirs(root: Path) -> tuple[Path, Path, Path]:
    """Create backup root / files / logs directories."""
    files = root / "files"
    logs = root / "logs"
    root.mkdir(parents=True, exist_ok=True)
    files.mkdir(parents=True, exist_ok=True)
    logs.mkdir(parents=True, exist_ok=True)
    return root, files, logs


def config_path(root: Path) -> Path:
    """Path to config.json."""
    return root / "config.json"


def load_settings(root: Path) -> BackupSettings:
    """Read settings from disk (or defaults)."""
    ensure_dirs(root)
    path = config_path(root)
    if not path.exists():
        settings = BackupSettings()
        save_settings(root, settings)
        return settings
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
        if not isinstance(raw, dict):
            return BackupSettings()
        return BackupSettings.from_dict(raw)
    except (OSError, json.JSONDecodeError):
        return BackupSettings()


def save_settings(root: Path, settings: BackupSettings) -> BackupSettings:
    """Persist settings atomically."""
    ensure_dirs(root)
    path = config_path(root)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(
        json.dumps(settings.to_dict(), ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    tmp.replace(path)
    return settings


def append_log(root: Path, message: str, *, level: str = "INFO") -> Path:
    """Append a line to today's backup log file."""
    _, _, logs = ensure_dirs(root)
    day = datetime.now(UTC).strftime("%Y-%m-%d")
    path = logs / f"backup-{day}.log"
    ts = datetime.now(UTC).strftime("%H:%M:%S")
    with path.open("a", encoding="utf-8") as fh:
        fh.write(f"{ts}Z [{level}] {message}\n")
    return path


def safe_name(name: str) -> str:
    """Validate a relative file name (no path traversal)."""
    if not name or not _SAFE_NAME.match(name) or ".." in name:
        raise ValueError("Некорректное имя файла")
    return name


def list_dir_files(directory: Path) -> list[dict[str, Any]]:
    """List files in a directory with metadata."""
    if not directory.exists():
        return []
    items: list[dict[str, Any]] = []
    for path in sorted(
        directory.iterdir(), key=lambda p: p.stat().st_mtime, reverse=True
    ):
        if not path.is_file():
            continue
        st = path.stat()
        items.append(
            {
                "name": path.name,
                "size_bytes": st.st_size,
                "modified_at": datetime.fromtimestamp(st.st_mtime, tz=UTC).isoformat(),
            },
        )
    return items


def delete_file(directory: Path, name: str) -> None:
    """Delete one file from directory."""
    safe = safe_name(name)
    path = (directory / safe).resolve()
    if path.parent != directory.resolve() or not path.is_file():
        raise FileNotFoundError(safe)
    path.unlink()


def database_url_to_pg_dsn(database_url: str) -> str:
    """Convert SQLAlchemy async URL to libpq URI for pg_dump."""
    url = database_url.replace("postgresql+asyncpg://", "postgresql://", 1)
    url = url.replace("postgres+asyncpg://", "postgresql://", 1)
    return url


def pg_dump_available() -> bool:
    """Return True when pg_dump is on PATH."""
    return shutil.which("pg_dump") is not None


async def run_pg_dump(database_url: str, dest: Path) -> None:
    """Run pg_dump -Fc into dest (async wrapper)."""
    import os

    dsn = database_url_to_pg_dsn(database_url)
    parsed = urlparse(dsn)
    env = os.environ.copy()
    if parsed.password:
        env["PGPASSWORD"] = unquote(parsed.password)

    cmd = [
        "pg_dump",
        "--format=custom",
        "--no-owner",
        "--no-acl",
        f"--dbname={dsn}",
        f"--file={dest}",
    ]

    def _run() -> None:
        result = subprocess.run(  # noqa: S603
            cmd,
            check=False,
            capture_output=True,
            text=True,
            env=env,
            timeout=600,
        )
        if result.returncode != 0:
            err = (result.stderr or result.stdout or "pg_dump failed").strip()
            raise RuntimeError(err[:800])

    await asyncio.to_thread(_run)


async def run_sql_fallback_dump(database_url: str, dest: Path) -> None:
    """Fallback dump via asyncpg COPY of public tables into gzip SQL."""
    import asyncpg  # type: ignore[import-untyped]

    dsn = database_url_to_pg_dsn(database_url)

    def _sync_dump() -> None:
        async def _inner() -> None:
            conn = await asyncpg.connect(dsn)
            try:
                tables = await conn.fetch(
                    """
                    SELECT tablename FROM pg_tables
                    WHERE schemaname = 'public'
                    ORDER BY tablename
                    """,
                )
                with gzip.open(dest, "wt", encoding="utf-8") as fh:
                    fh.write("-- LOGBOOK fallback SQL dump (gzip)\n")
                    fh.write(f"-- {datetime.now(UTC).isoformat()}\n")
                    fh.write("BEGIN;\n")
                    for row in tables:
                        table = str(row["tablename"])
                        fh.write(f"\n-- TABLE {table}\n")
                        fh.write(f'TRUNCATE TABLE "{table}" CASCADE;\n')
                        records = await conn.fetch(f'SELECT * FROM "{table}"')  # noqa: S608
                        if not records:
                            continue
                        cols = list(records[0].keys())
                        col_sql = ", ".join(f'"{c}"' for c in cols)
                        for rec in records:
                            values: list[str] = []
                            for c in cols:
                                v = rec[c]
                                if v is None:
                                    values.append("NULL")
                                elif isinstance(v, (int, float)):
                                    values.append(str(v))
                                elif isinstance(v, bool):
                                    values.append("TRUE" if v else "FALSE")
                                else:
                                    s = str(v).replace("'", "''")
                                    values.append(f"'{s}'")
                            fh.write(
                                f'INSERT INTO "{table}" ({col_sql}) '
                                f"VALUES ({', '.join(values)});\n",
                            )
                    fh.write("COMMIT;\n")
            finally:
                await conn.close()

        asyncio.run(_inner())

    await asyncio.to_thread(_sync_dump)


async def copy_media(media_root: Path, dest_dir: Path) -> Path | None:
    """Copy media directory contents into dest_dir."""
    if not media_root.exists() or not any(media_root.iterdir()):
        return None
    target = dest_dir / "media"
    if target.exists():
        shutil.rmtree(target)

    def _copy() -> None:
        shutil.copytree(media_root, target, dirs_exist_ok=True)

    await asyncio.to_thread(_copy)
    return target


def apply_retention(root: Path, settings: BackupSettings) -> dict[str, int]:
    """Delete old backup files and logs by retention settings."""
    _, files_dir, logs_dir = ensure_dirs(root)
    now = datetime.now(UTC)
    file_cutoff = now - timedelta(days=settings.retention_days)
    log_cutoff = now - timedelta(days=settings.keep_logs_days)
    removed_files = 0
    removed_logs = 0
    for path in files_dir.iterdir():
        if path.is_file():
            mtime = datetime.fromtimestamp(path.stat().st_mtime, tz=UTC)
            if mtime < file_cutoff:
                path.unlink(missing_ok=True)
                removed_files += 1
    for path in logs_dir.iterdir():
        if path.is_file():
            mtime = datetime.fromtimestamp(path.stat().st_mtime, tz=UTC)
            if mtime < log_cutoff:
                path.unlink(missing_ok=True)
                removed_logs += 1
    return {"removed_files": removed_files, "removed_logs": removed_logs}


def next_run_iso(settings: BackupSettings, now: datetime | None = None) -> str | None:
    """Compute next scheduled run in UTC ISO format."""
    if not settings.enabled:
        return None
    now = now or datetime.now(UTC)
    candidate = now.replace(
        hour=settings.schedule_hour,
        minute=settings.schedule_minute,
        second=0,
        microsecond=0,
    )
    if candidate <= now:
        candidate = candidate + timedelta(days=1)
    return candidate.isoformat()


def should_run_now(settings: BackupSettings, now: datetime | None = None) -> bool:
    """Return True if a scheduled backup is due."""
    if not settings.enabled:
        return False
    now = now or datetime.now(UTC)
    if now.hour != settings.schedule_hour or now.minute != settings.schedule_minute:
        return False
    if settings.last_run_at:
        try:
            last = datetime.fromisoformat(settings.last_run_at)
            if last.tzinfo is None:
                last = last.replace(tzinfo=UTC)
            if (now - last) < timedelta(minutes=2):
                return False
        except ValueError:
            pass
    return True


async def run_backup(
    *,
    root: Path,
    database_url: str,
    media_root: Path | None,
) -> dict[str, Any]:
    """Execute a backup according to current settings."""
    settings = load_settings(root)
    _, files_dir, _ = ensure_dirs(root)
    stamp = datetime.now(UTC).strftime("%Y%m%d-%H%M%S")
    created: list[str] = []
    append_log(root, f"Backup started ({stamp})")

    try:
        if settings.include_database:
            if pg_dump_available():
                dest = files_dir / f"db-{stamp}.dump"
                await run_pg_dump(database_url, dest)
                created.append(dest.name)
                append_log(root, f"Database dump (pg_dump): {dest.name}")
            else:
                dest = files_dir / f"db-{stamp}.sql.gz"
                await run_sql_fallback_dump(database_url, dest)
                created.append(dest.name)
                append_log(
                    root,
                    f"Database dump (SQL fallback, pg_dump missing): {dest.name}",
                    level="WARN",
                )

        if settings.include_media and media_root is not None:
            if not media_root.exists() or not any(media_root.iterdir()):
                append_log(root, "Media skipped (empty or missing)", level="WARN")
            else:
                staging = files_dir / f"media-{stamp}-src"
                staging.mkdir(parents=True, exist_ok=True)
                await copy_media(media_root, staging)
                archive_base = files_dir / f"media-{stamp}"

                def _tar() -> None:
                    shutil.make_archive(str(archive_base), "gztar", root_dir=staging)

                await asyncio.to_thread(_tar)
                shutil.rmtree(staging, ignore_errors=True)
                gz = files_dir / f"media-{stamp}.tar.gz"
                if gz.exists():
                    created.append(gz.name)
                    append_log(root, f"Media archive: {gz.name}")

        cleanup = apply_retention(root, settings)
        append_log(
            root,
            "Retention cleanup: "
            f"files={cleanup['removed_files']} "
            f"logs={cleanup['removed_logs']}",
        )

        settings.last_run_at = datetime.now(UTC).isoformat()
        settings.last_run_status = "ok"
        settings.last_run_error = None
        save_settings(root, settings)
        append_log(root, "Backup finished OK")
        return {
            "status": "ok",
            "created": created,
            "cleanup": cleanup,
            "engine": "pg_dump" if pg_dump_available() else "sql_fallback",
        }
    except Exception as exc:  # noqa: BLE001
        settings.last_run_at = datetime.now(UTC).isoformat()
        settings.last_run_status = "error"
        settings.last_run_error = str(exc)[:500]
        save_settings(root, settings)
        append_log(root, f"Backup failed: {exc}", level="ERROR")
        raise
