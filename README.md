# LOGBOOK — микросервисная платформа

Платформа ЛОГБУК: UI, API Gateway, domain API (Postgres), воркеры транскрибации / LLM / Telegram / уведомлений, Redis и RabbitMQ.

**Запуск — только через Docker Compose.**

## Как работают сервисы вместе

Межсервисный **асинхронный** транспорт — **только RabbitMQ**. Синхронный HTTP между сервисами допустим лишь на edge: браузер → `api-gateway` → `core-api` (CRUD/auth). Воркеры друг друга и gateway по HTTP не вызывают.

```text
Internet
   │
   ├─► web (edge)  ──HTTP──►  api-gateway (edge + backend)
   │                              │
   │                              ├─ HTTP ──► core-api ── SQL ──► Postgres
   │                              │                │
   │                              │                ├─ outbox ──AMQP──► logbook.commands
   │                              │                │
   │                              │                └─ consume platform.events ──► transcriptions / reports
   │                              │
   │                              └─ AMQP (debug) ──► logbook.commands
   │                                                       │
   │                    ┌──────────────────────────────────┼──────────────────────────┐
   │                    ▼                                  ▼                          ▼
   │              transcription                         llm                   notifications
   │              telegram-bot
   │                    │                                  │                          │
   │                    └──────── AMQP events ─────────────┴──────────────────────────┘
   │                                      │
   │                                      ▼
   │                         logbook.events → platform.events → core-api
```

| Компонент | Роль в потоке |
|-----------|----------------|
| [apps/web](apps/web) | UI: папки, документы, auth. Ходит только в HTTP API gateway. |
| [api-gateway](services/api-gateway) | Публичный HTTP API. Проксирует domain в `core-api`; debug-команды в брокер. |
| [core-api](services/core-api) | Домен + auth + Postgres. Outbox → команды; consumer `platform.events` → БД. |
| [transcription](services/transcription) | ASR: читает `storage_key` из shared media → `*.done`. |
| [llm](services/llm) | LLM-отчёт → `*.done`. |
| [notifications](services/notifications) | Доставка каналов (stub); команда из outbox. |
| [telegram-bot](services/telegram-bot) | Stub Telegram. |
| [libs/common](libs/common) | Topology AMQP, retries, DLQ, reconnect. |
| Redis | Health ping (пока без бизнес-логики). |
| RabbitMQ | Команды и события. |
| Postgres | Домен + transactional outbox. |
| media volume | Аудиофайлы (`MEDIA_ROOT`); shared core-api ↔ transcription. |

### Целевой пайплайн документа (реализован)

1. UI/`POST .../documents` → `core-api` сохраняет документ/asset на диск + строки в Postgres.
2. В той же транзакции — outbox `transcription.transcribe` (`storage_key`, не base64).
3. Outbox publisher → `logbook.commands` → `transcription`.
4. `transcription` → `logbook.events` → `platform.events`.
5. `core-api` consumer пишет `transcriptions`, ставит outbox `llm.generate_report`.
6. `llm` → event → `core-api` пишет `reports`, `document.status=ready`.

### Брокер: exchanges и очереди

| Exchange | Назначение |
|----------|------------|
| `logbook.commands` | команды воркерам (`{service}.{action}`) |
| `logbook.events` | результаты (`{service}.{action}.done` / `.failed`) |
| `*.dlx` | dead-letter |

| Очередь | Кто читает |
|---------|------------|
| `*.commands` | соответствующие воркеры |
| `platform.events` | **core-api** |

## Что ещё можно улучшить

| # | Тема |
|---|------|
| 1 | Object storage (S3/MinIO) вместо локального volume |
| 2 | Реальные каналы notifications / telegram-bot |
| 3 | SSE/WebSocket статуса документа (сейчас polling `GET /documents/{id}`) |
| 4 | Подключить `deploy/rabbitmq/definitions.json` в Compose |
| 5 | Идемпотентность по `correlation_id` (таблица processed events) |

## Структура репозитория

Подробнее: [STRUCTURE.md](STRUCTURE.md).

| Путь | Назначение |
|------|------------|
| [apps/web](apps/web) | React UI |
| [services/api-gateway](services/api-gateway) | HTTP edge + publish команд |
| [services/core-api](services/core-api) | Auth + domain + Postgres |
| [services/transcription](services/transcription) | Worker ASR |
| [services/llm](services/llm) | Worker LLM |
| [services/telegram-bot](services/telegram-bot) | Worker Telegram (stub) |
| [services/notifications](services/notifications) | Worker уведомлений |
| [libs/common](libs/common) | Shared: settings, logging, messaging |
| [deploy/docker](deploy/docker) | Docker images |
| [deploy/rabbitmq](deploy/rabbitmq) | Конфиг брокера |
| [docs/](docs) | Schema DB, runbooks |

Сети Docker:

- `edge` — снаружи: `web`, `api-gateway`
- `backend` — Redis, RabbitMQ, Postgres, воркеры, `core-api` (порты на хост не публикуются, кроме gateway)

## Быстрый старт (dev)

```bash
cp .env.example .env
docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build
```

- UI: http://localhost:5173  
- API: http://localhost:8080/health  

Пример debug-команды воркеру (прод-путь — upload через `core-api`):

```bash
curl -s -X POST http://localhost:8080/api/v1/commands/transcription \
  -H 'content-type: application/json' \
  -d '{"action":"ping","payload":{"hello":true}}'
```

Подробнее: [docs/runbooks/dev.md](docs/runbooks/dev.md).

## Production

```bash
cp .env.example .env
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
```

Подробнее: [docs/runbooks/prod.md](docs/runbooks/prod.md).

## Makefile

```bash
make up-dev
make down-dev
make up-prod
make down-prod
make sync
make lint
make test
make ci
make deploy-prod          # на сервере; ARGS='web' — только выбранные
```

CI/CD (GitHub Actions → SSH → Compose): [docs/runbooks/cicd.md](docs/runbooks/cicd.md).

## Python-стандарт

В каждом сервисе: **uv**, ruff, mypy `--strict`, pytest.
