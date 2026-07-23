#!/bin/sh
set -eu

# Named volumes are root-owned on first create; appuser (uid 10001) must write.
if [ "$(id -u)" = "0" ]; then
  media_root="${MEDIA_ROOT:-/data/media}"
  backup_dir="${BACKUP_DIR:-/data/backups}"
  if [ -d "$media_root" ]; then
    # Best-effort: transcription mounts media read-only.
    chown -R appuser:appuser "$media_root" 2>/dev/null || true
  fi
  mkdir -p "$backup_dir" 2>/dev/null || true
  if [ -d "$backup_dir" ]; then
    chown -R appuser:appuser "$backup_dir" 2>/dev/null || true
  fi
  # Drop privileges with a proper home (asyncpg reads $HOME/.postgresql/).
  export HOME=/home/appuser
  export USER=appuser
  export LOGNAME=appuser
  cd /app/services/"${SERVICE_NAME}"
  exec setpriv --reuid=appuser --regid=appuser --clear-groups -- "$@"
fi

exec "$@"
