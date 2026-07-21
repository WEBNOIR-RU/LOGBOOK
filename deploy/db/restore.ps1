$ErrorActionPreference = "Stop"

$root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$composeArgs = @(
  "compose",
  "-f", (Join-Path $root "docker-compose.yml"),
  "-f", (Join-Path $root "docker-compose.dev.yml")
)

$backupDir = Join-Path $root "deploy\db\backups"
$fullSql = Join-Path $backupDir "tovarishch_20260720_174953_full.sql"
$containerFile = "/tmp/tovarishch_20260720_174953_full.sql"
$dbUser = if ($env:POSTGRES_USER) { $env:POSTGRES_USER } else { "tovarishch" }
$dbName = if ($env:POSTGRES_DB) { $env:POSTGRES_DB } else { "tovarishch" }

if (-not (Test-Path $fullSql)) {
  throw "Dump not found: $fullSql"
}

Write-Host "==> Ensuring postgres is running..."
& docker @composeArgs up -d postgres | Out-Null

Write-Host "==> Waiting for postgres..."
for ($i = 0; $i -lt 60; $i++) {
  & docker @composeArgs exec -T postgres pg_isready -U $dbUser -d $dbName *> $null
  if ($LASTEXITCODE -eq 0) {
    break
  }
  Start-Sleep -Seconds 1
}
& docker @composeArgs exec -T postgres pg_isready -U $dbUser -d $dbName

Write-Host "==> Resetting public schema..."
& docker @composeArgs exec -T postgres psql -U $dbUser -d $dbName -v ON_ERROR_STOP=1 -c "DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public; GRANT ALL ON SCHEMA public TO PUBLIC;"

Write-Host "==> Copying SQL dump into container without re-encoding..."
& docker cp $fullSql "logbook-postgres-1:$containerFile"

Write-Host "==> Restoring full.sql inside container..."
& docker @composeArgs exec -T postgres sh -lc "psql -U $dbUser -d $dbName -v ON_ERROR_STOP=1 -f $containerFile"

Write-Host "==> Truncating sessions / JWT denylist..."
& docker @composeArgs exec -T postgres psql -U $dbUser -d $dbName -v ON_ERROR_STOP=1 -c "TRUNCATE TABLE user_sessions, revoked_access_jtis, registration_consumed_jtis, registration_challenges CASCADE;"

Write-Host "==> Applying alembic migrations..."
& docker @composeArgs exec -T core-api /app/services/core-api/.venv/bin/alembic upgrade head

Write-Host "==> Verifying UTF-8 sample..."
& docker @composeArgs exec -T postgres psql -U $dbUser -d $dbName -c "SELECT id, title FROM report_types ORDER BY id;"

Write-Host "==> Done."
