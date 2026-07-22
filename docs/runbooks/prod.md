# Prod runbook

Production через Docker Compose (без bind-mount исходников).

Автодеплой из GitHub Actions (CI/CD, SSH, пользователь `deploy`, выборочный rebuild, rollback): [cicd.md](cicd.md) — см. особенно § 3.1 «Шпаргалка: как зайти и что делать под deploy».

## Периметр

Наружу публикуются **только**:

| Сервис | Порт | Env |
|--------|------|-----|
| `web` (Nginx) | `80` | `PROD_WEB_PORT` |
| `api-gateway` | `8000` | `PROD_GATEWAY_PORT` |

На сети `backend` без host-портов: Redis, RabbitMQ, transcription, llm, telegram-bot, notifications.

Межсервисный транспорт — RabbitMQ (`logbook.commands` / `logbook.events`).

## Prerequisites

```bash
cp .env.example .env
# задайте секреты (RABBITMQ_PASSWORD, TELEGRAM_BOT_TOKEN, …)
```

## Поднять стек

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml --profile web up -d --build
# или
make up-prod
# выборочный деплой / откат образов:
./deploy/scripts/deploy-prod.sh ALL
```

## Health

```bash
curl -s http://localhost:8000/health
curl -s http://localhost/health
```

Nginx проксирует `/api/` на `api-gateway` внутри сети `edge`.

## Логи и остановка

```bash
make logs-prod
make down-prod
```
