# Prod runbook

Production через Docker Compose (без bind-mount исходников).

Автодеплой из GitHub Actions (CI/CD, SSH, пользователь `deploy`, выборочный rebuild, rollback): [cicd.md](cicd.md) — см. особенно § 3.1 «Шпаргалка: как зайти и что делать под deploy».

## Периметр (одна точка входа)

```text
Интернет :443
    → хост nginx/caddy   (deploy/nginx/host-edge.conf.example)
    → 127.0.0.1:8088     (Docker web, loopback only)
    → /api/ → api-gateway (только Docker-сеть edge)
```

| Слой | Что слушает | Env / файл |
|------|-------------|------------|
| Хост TLS | `80` / `443` | `deploy/nginx/host-edge.conf.example` |
| Docker `web` | `127.0.0.1:${PROD_WEB_PORT:-8088}` → `:80` | nginx + статика |
| `api-gateway` | **не** публикуется на хост | только через `web` `/api/` |

`web` в prod-overlay всегда поднимается (profile сброшен). Образ — `Dockerfile` target **`production`**. Dev (Vite `:5173`) — только `docker-compose.dev.yml`.

На сети `backend` без host-портов: Redis, RabbitMQ, transcription, llm, telegram-bot, notifications.

Межсервисный транспорт — RabbitMQ (`logbook.commands` / `logbook.events`).

## Prerequisites

```bash
cp .env.example .env
# секреты + PUBLIC_APP_URL=https://your.domain.example
# PROD_WEB_PORT=8088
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
# gateway напрямую с хоста недоступен — проверка из контейнера:
docker compose -f docker-compose.yml -f docker-compose.prod.yml exec -T api-gateway \
  python -c "import urllib.request; print(urllib.request.urlopen('http://127.0.0.1:8000/health').read())"
```

Контейнерный nginx проксирует `/api/` на `api-gateway` внутри сети `edge`.

## Хостовый nginx (TLS)

См. [deploy/nginx/host-edge.conf.example](../../deploy/nginx/host-edge.conf.example) и [cicd.md §10](cicd.md).

## Логи и остановка

```bash
make logs-prod
make down-prod
```
