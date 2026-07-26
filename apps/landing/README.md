# Логбук — маркетинговый лендинг (log-book.tech)

Vite + React 19 + Tailwind 4 + GSAP. Дизайн и копирайт перенесены из `website_logbook`.

## Локально

```bash
cd apps/landing
npm ci
npm run dev   # http://127.0.0.1:5175
```

Contact API (форма «Для бизнеса» + прокси тарифов):

```bash
cd apps/landing
# SMTP берётся из корневого .env платформы (SMTP_*, MAIL_*, ADMIN_EMAILS)
uv sync
uv run uvicorn server.business_request_api:app --host 127.0.0.1 --port 8787
```

Vite проксирует `/api/business-request` и `/api/plans` → `CONTACT_API_TARGET` (по умолчанию `http://127.0.0.1:8787`).

## Тарифы и заявки

- Тарифы: `GET /api/plans` → `landing-contact` → `core-api` `GET /api/v1/plans` (публичный каталог).
- Заявки «Для бизнеса»: `POST /api/business-request` → письмо на первый адрес из `ADMIN_EMAILS`.
- SMTP: те же `SMTP_*` + `MAIL_LOGIN_NOTIFY` / `MAIL_PASSWORD_NOTIFY`, что у notifications.

## Prod (Docker)

Сервис `landing` слушает loopback `PROD_LANDING_PORT` (по умолчанию **8090**).
Хост-nginx проксирует `log-book.tech` → `127.0.0.1:8090`.

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build landing landing-contact core-api
```

См. `deploy/nginx/host-edge.conf.example`.
