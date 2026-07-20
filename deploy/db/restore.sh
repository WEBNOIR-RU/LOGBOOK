#!/usr/bin/env bash
# Restore tovarishch snapshot into Compose postgres.
# Usage (from repo root):
#   ./deploy/db/restore.sh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
BACKUP_DIR="${ROOT}/deploy/db/backups"
COMPOSE=(docker compose -f "${ROOT}/docker-compose.yml" -f "${ROOT}/docker-compose.dev.yml")
DUMP="${BACKUP_DIR}/tovarishch_20260720_174953.dump"
FULL_SQL="${BACKUP_DIR}/tovarishch_20260720_174953_full.sql"
USER_NAME="${POSTGRES_USER:-tovarishch}"
DB_NAME="${POSTGRES_DB:-tovarishch}"

echo "==> Waiting for postgres..."
"${COMPOSE[@]}" up -d postgres
for _ in $(seq 1 60); do
  if "${COMPOSE[@]}" exec -T postgres pg_isready -U "${USER_NAME}" -d "${DB_NAME}" >/dev/null 2>&1; then
    break
  fi
  sleep 1
done
"${COMPOSE[@]}" exec -T postgres pg_isready -U "${USER_NAME}" -d "${DB_NAME}"

echo "==> Resetting public schema..."
"${COMPOSE[@]}" exec -T postgres psql -U "${USER_NAME}" -d "${DB_NAME}" -v ON_ERROR_STOP=1 <<'SQL'
DROP SCHEMA IF EXISTS public CASCADE;
CREATE SCHEMA public;
GRANT ALL ON SCHEMA public TO PUBLIC;
SQL

if [[ -f "${DUMP}" ]]; then
  echo "==> Restoring from custom dump..."
  "${COMPOSE[@]}" exec -T postgres pg_restore \
    -U "${USER_NAME}" -d "${DB_NAME}" --no-owner --no-acl \
    < "${DUMP}" || true
elif [[ -f "${FULL_SQL}" ]]; then
  echo "==> Restoring from full.sql (stripping \\restrict / OWNER)..."
  TMP_SQL="$(mktemp)"
  sed -e '/^\\restrict /d' \
      -e '/^\\unrestrict/d' \
      -e "s/OWNER TO [^;]*;/OWNER TO ${USER_NAME};/g" \
      "${FULL_SQL}" > "${TMP_SQL}"
  "${COMPOSE[@]}" exec -T postgres psql -U "${USER_NAME}" -d "${DB_NAME}" -v ON_ERROR_STOP=1 < "${TMP_SQL}"
  rm -f "${TMP_SQL}"
else
  echo "ERROR: no dump or full.sql in ${BACKUP_DIR}" >&2
  exit 1
fi

echo "==> Truncating sessions / JWT denylist..."
"${COMPOSE[@]}" exec -T postgres psql -U "${USER_NAME}" -d "${DB_NAME}" -v ON_ERROR_STOP=1 <<'SQL'
TRUNCATE TABLE
  user_sessions,
  revoked_access_jtis,
  registration_consumed_jtis,
  registration_challenges
CASCADE;
SQL

# Optional: override password for local smoke (off by default — keeps dump hashes).
#   SMOKE_PASSWORD_RESET=1 ./deploy/db/restore.sh
if [[ "${SMOKE_PASSWORD_RESET:-0}" == "1" ]] && command -v uv >/dev/null 2>&1; then
  SMOKE_EMAIL="${SMOKE_EMAIL:-timofej.makarenko@mail.ru}"
  SMOKE_PASSWORD="${SMOKE_PASSWORD:-LogbookSmoke1!}"
  echo "==> Setting smoke password for ${SMOKE_EMAIL}..."
  HASH="$(
    cd "${ROOT}/services/core-api" && \
    uv run python -c "import bcrypt,sys; print(bcrypt.hashpw(sys.argv[1].encode(), bcrypt.gensalt()).decode())" "${SMOKE_PASSWORD}"
  )"
  "${COMPOSE[@]}" exec -T postgres psql -U "${USER_NAME}" -d "${DB_NAME}" -v ON_ERROR_STOP=1 \
    -c "UPDATE users SET password_hash = '${HASH}' WHERE email = '${SMOKE_EMAIL}';"
else
  echo "==> Keeping password hashes from dump (set SMOKE_PASSWORD_RESET=1 to override)"
fi

echo "==> Verifying row counts..."
"${COMPOSE[@]}" exec -T postgres psql -U "${USER_NAME}" -d "${DB_NAME}" -c "
SELECT 'users' AS t, COUNT(*)::int AS n FROM users
UNION ALL SELECT 'companies', COUNT(*)::int FROM companies
UNION ALL SELECT 'workspaces', COUNT(*)::int FROM workspaces
UNION ALL SELECT 'folders', COUNT(*)::int FROM folders
UNION ALL SELECT 'documents', COUNT(*)::int FROM documents
UNION ALL SELECT 'document_assets', COUNT(*)::int FROM document_assets
UNION ALL SELECT 'transcriptions', COUNT(*)::int FROM transcriptions
UNION ALL SELECT 'reports', COUNT(*)::int FROM reports
UNION ALL SELECT 'report_types', COUNT(*)::int FROM report_types
UNION ALL SELECT 'plans', COUNT(*)::int FROM plans
UNION ALL SELECT 'plan_limits', COUNT(*)::int FROM plan_limits
UNION ALL SELECT 'roles', COUNT(*)::int FROM roles
UNION ALL SELECT 'chat_messages', COUNT(*)::int FROM chat_messages
UNION ALL SELECT 'user_sessions', COUNT(*)::int FROM user_sessions
ORDER BY 1;
"

echo "==> Alembic stamp (if core-api is up)..."
if "${COMPOSE[@]}" ps --status running 2>/dev/null | grep -q core-api; then
  "${COMPOSE[@]}" exec -T core-api uv run alembic stamp 20260525_0014 || true
else
  echo "    core-api not running yet — stamp later:"
  echo "    docker compose ... exec core-api uv run alembic stamp 20260525_0014"
fi

echo "==> Done."
if [[ "${SMOKE_PASSWORD_RESET:-0}" == "1" ]]; then
  echo "    Smoke login: ${SMOKE_EMAIL:-timofej.makarenko@mail.ru} / ${SMOKE_PASSWORD:-LogbookSmoke1!}"
fi
