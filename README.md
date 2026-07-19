# LOGBOOK — микросервисная платформа

Высоконагружаемая платформа ЛОГБУК: UI, API Gateway, сервисы транскрибации / LLM / Telegram / уведомлений, Redis и RabbitMQ.

**Запуск — только через Docker Compose.**

## Архитектура

Межсервисное общение — **только через RabbitMQ**.

Сети Docker:

- `edge` — снаружи доступны только `web` и `api-gateway`
- `backend` — Redis, RabbitMQ, воркеры (порты на хост не публикуются)

HTTP снаружи: единственный API-вход — `api-gateway` (+ UI `web`).

```text
Internet --> web (edge)
         --> api-gateway (edge + backend) --AMQP--> logbook.commands
                                                         |
                              [backend network only]     |
                 +-------------------+-------------------+------------------+
                 v                   v                   v                  v
           transcription            llm           notifications       telegram-bot
                 |                   |                   |                  |
                 +-------------- AMQP events (logbook.events) --------------+
```

| Exchange | Назначение |
|----------|------------|
| `logbook.commands` | команды воркерам (`{service}.{action}`) |
| `logbook.events` | события/результаты (`{service}.{action}.done`) |

## Структура репозитория (system design)

Подробнее: [STRUCTURE.md](STRUCTURE.md).

| Каталог | Что это |
|---------|---------|
| `apps/` | Клиентские приложения (UI) |
| `services/` | Микросервисы / workers |
| `libs/` | Shared libraries (общий код) |
| `deploy/` | Артефакты деплоя: Dockerfiles, конфиги брокера |
| `docs/` | Документация и runbooks |

| Путь | Назначение |
|------|------------|
| [apps/web](apps/web) | React UI |
| [services/api-gateway](services/api-gateway) | API Gateway — единственный HTTP-вход |
| [services/transcription](services/transcription) | Worker транскрибации |
| [services/llm](services/llm) | Worker LLM |
| [services/telegram-bot](services/telegram-bot) | Worker Telegram |
| [services/notifications](services/notifications) | Worker уведомлений |
| [libs/common](libs/common) | Shared lib: settings, logging, messaging |
| [deploy/docker](deploy/docker) | Docker images (build context) |

## Быстрый старт (dev)

```bash
cp .env.example .env
docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build
```

- UI: http://localhost:5173  
- API: http://localhost:8000/health  

Пример команды воркеру:

```bash
curl -s -X POST http://localhost:8000/api/v1/commands/transcription \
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
```

## Python-стандарт

В каждом сервисе: **uv**, ruff, mypy `--strict`, pytest.
