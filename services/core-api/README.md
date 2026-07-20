# core-api

FastAPI service for auth and domain reads over PostgreSQL (`tovarishch` schema).

## Stack

- FastAPI + SQLAlchemy 2 (async) + asyncpg
- Alembic stamp `20260525_0014` (schema comes from dump restore, not `upgrade`)
- bcrypt (`$2b$`) + JWT

## Local (Compose)

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d postgres redis rabbitmq core-api api-gateway
./deploy/db/restore.sh
```

Place a dump under `deploy/db/backups/` (gitignored):

- preferred: `tovarishch_20260720_174953.dump`
- fallback: `tovarishch_20260720_174953_full.sql`

Schema reference (committed): [`docs/database/`](../../docs/database/).

## HTTP

Proxied by `api-gateway` at `/api/v1/*`:

| Method | Path |
|--------|------|
| POST | `/auth/login`, `/auth/refresh`, `/auth/logout` |
| GET | `/me` |
| GET | `/workspaces`, `/workspaces/{id}/folders`, `/workspaces/{id}/documents` |
| GET | `/documents/{id}` |
| GET | `/health` |

## Tests

```bash
cd services/core-api
uv sync
uv run pytest
uv run ruff check .
uv run mypy . --strict
```
