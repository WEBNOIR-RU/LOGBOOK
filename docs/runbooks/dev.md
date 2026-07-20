# Dev runbook

Запуск платформы LOGBOOK в development **только через Docker**.

## Сеть и периметр

| Сеть | Кто | Порты на хост |
|------|-----|---------------|
| `edge` | `web`, `api-gateway` | да (`5173`, `8000`) |
| `backend` | Redis, RabbitMQ, воркеры | **нет** |

Снаружи нельзя достучаться до transcription / llm / notifications / telegram-bot / Redis / RabbitMQ.
Единственный API-вход — `api-gateway`. UI — `web`.

Воркеры общаются с gateway **только через RabbitMQ** внутри `backend`.

## Prerequisites

```bash
cp .env.example .env
```

## Поднять стек

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build
# или
make up-dev
```

## URL (хост)

| Компонент | URL |
|-----------|-----|
| Web (Vite) | http://localhost:5173 |
| API Gateway | http://localhost:8000/health |
| Gateway status | http://localhost:8000/api/v1/status |

RabbitMQ Management / Redis с хоста недоступны. Для отладки:

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml exec rabbitmq rabbitmq-diagnostics ping
docker compose -f docker-compose.yml -f docker-compose.dev.yml logs -f transcription
```

## Пример команды через API

```bash
curl -s -X POST http://localhost:8000/api/v1/commands/transcription \
  -H 'content-type: application/json' \
  -d '{"action":"ping","payload":{"hello":true}}'
```

## Lint / tests (хост + uv)

```bash
make sync
make lint
make test
```

## Календарь

События хранятся в Postgres (`calendar_events`, scopes `personal` / `company`) и отдаются через:

- `GET/POST /api/v1/workspaces/{id}/calendar-events`
- `PATCH/DELETE /api/v1/calendar-events/{id}`

Протоколы и файлы в UI календаря — это `documents` workspace, размеченные по `created_at` (не FK к событию).

После обновления кода примените миграцию:

```bash
docker compose exec core-api alembic upgrade head
# или локально из services/core-api:
uv run alembic upgrade head
```

## VK ID OAuth

Настройка приложения и переменных: [vk-id.md](./vk-id.md).
