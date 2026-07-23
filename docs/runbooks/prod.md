# Prod runbook

Production через Docker Compose (без bind-mount исходников).

Автодеплой из GitHub Actions (CI/CD, SSH, пользователь `deploy`, выборочный rebuild, rollback): [cicd.md](cicd.md) — см. особенно § 3.1 «Шпаргалка: как зайти и что делать под deploy».

## Периметр (две точки входа)

```text
Интернет :443
    → хост nginx/caddy   (deploy/nginx/host-edge.conf.example)
    → app.log-book.tech  → 127.0.0.1:8088  (Docker web → api-gateway)
    → admin.log-book.tech → 127.0.0.1:8089 (Docker admin → admin-api)
```

| Слой | Что слушает | Env / файл |
|------|-------------|------------|
| Хост TLS | `80` / `443` | `deploy/nginx/host-edge.conf.example` |
| Docker `web` | `127.0.0.1:${PROD_WEB_PORT:-8088}` → `:80` | nginx + статика |
| Docker `admin` | `127.0.0.1:${PROD_ADMIN_PORT:-8089}` → `:80` | nginx + админ SPA |
| `api-gateway` | **не** публикуется на хост | только через `web` `/api/` |
| `admin-api` | **не** публикуется на хост | только через `admin` `/api/` |

`web` и `admin` в prod-overlay всегда поднимаются (profile сброшен). Образы — `Dockerfile` target **`production`**. Dev (Vite `:5173` / `:5174`) — только `docker-compose.dev.yml`.

На сети `backend` без host-портов: Redis, RabbitMQ, transcription, llm, telegram-bot, notifications.

Межсервисный транспорт — RabbitMQ (`logbook.commands` / `logbook.events`).

## Prerequisites

```bash
cp .env.example .env
# секреты + PUBLIC_APP_URL=https://app.log-book.tech
# PUBLIC_ADMIN_URL=https://admin.log-book.tech
# ADMIN_JWT_SECRET=<strong>
# ADMIN_EMAILS=you@example.com
# PROD_WEB_PORT=8088
# PROD_ADMIN_PORT=8089
```

## Поднять стек

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
# или
make up-prod
./deploy/scripts/deploy-prod.sh ALL
```

## Health

```bash
curl -sS "http://127.0.0.1:${PROD_WEB_PORT:-8088}/health"
curl -sS "http://127.0.0.1:${PROD_WEB_PORT:-8088}/api/v1/status"
curl -sS "http://127.0.0.1:${PROD_ADMIN_PORT:-8089}/health"
# gateway / admin-api напрямую с хоста недоступны — проверка из контейнера:
docker compose -f docker-compose.yml -f docker-compose.prod.yml exec -T api-gateway \
  python -c "import urllib.request; print(urllib.request.urlopen('http://127.0.0.1:8000/health').read())"
docker compose -f docker-compose.yml -f docker-compose.prod.yml exec -T admin-api \
  python -c "import urllib.request; print(urllib.request.urlopen('http://127.0.0.1:8000/health').read())"
```

Контейнерный nginx `web` проксирует `/api/` на `api-gateway`; `admin` — на `admin-api`.

## Хостовый nginx (TLS)

См. [deploy/nginx/host-edge.conf.example](../../deploy/nginx/host-edge.conf.example) и [cicd.md §10](cicd.md). Два `server_name`: `app.log-book.tech` и `admin.log-book.tech`.

## Логи и остановка

```bash
make logs-prod
make down-prod
```
