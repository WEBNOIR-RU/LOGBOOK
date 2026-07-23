# admin-api

Platform admin HTTP API for LOGBOOK (`admin.log-book.tech`).

## Auth

- Login with an existing user email/password, **or** credentials from
  `ADMIN_EMAILS` + `ADMIN_PASSWORD` when the email is not registered yet
  (`ADMIN_PASSWORD` creates the user; it does **not** reset existing passwords).
- User must have `users.is_platform_admin = true`.
- JWT uses `ADMIN_JWT_SECRET` and audience `admin` (app tokens are rejected).

## Endpoints

Prefix: `/api/v1/admin`

- `POST /auth/login|refresh|logout`, `GET /auth/me`
- `GET|PATCH /users`, revoke sessions
- `GET /analytics/overview`
- `GET /db/schema`, table row CRUD
- `POST /sql/execute` (DML only, audited)
- `CRUD /saved-queries`
- `GET /audit`

## Local

```bash
# from repo root, with postgres up and migration applied via core-api
cd services/admin-api
uv sync
ADMIN_JWT_SECRET=dev ADMIN_EMAILS=you@example.com \
  uv run uvicorn main:app --reload --app-dir src --port 8010
```
