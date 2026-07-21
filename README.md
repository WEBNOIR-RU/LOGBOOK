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
   │                              │                └─ AMQP publish ──► notifications.deliver
   │                              │
   │                              └─ AMQP publish ──► logbook.commands
   │                                                       │
   │                    ┌──────────────────────────────────┼──────────────────────────┐
   │                    ▼                                  ▼                          ▼
   │              transcription                         llm                   notifications
   │              telegram-bot
   │                    │                                  │                          │
   │                    └──────── AMQP events ─────────────┴──────────────────────────┘
   │                                      │
   │                                      ▼
   │                         logbook.events → очередь platform.events
   │                                      │
   │                                      ✗  (consumer в core-api пока НЕ подключён)
   │
   └─ Redis / RabbitMQ / Postgres — только сеть backend
```

| Компонент | Роль в потоке |
|-----------|----------------|
| [apps/web](apps/web) | UI: папки, документы, auth. Ходит только в HTTP API gateway. |
| [api-gateway](services/api-gateway) | Единственный публичный HTTP API. Проксирует domain-запросы в `core-api`; ставит команды воркерам в `logbook.commands`. |
| [core-api](services/core-api) | Домен и auth в Postgres. Владелец бизнес-данных. Публикует `notifications.deliver`. Должен потреблять `platform.events` и писать результаты ASR/LLM в БД — **пока не сделано**. |
| [transcription](services/transcription) | ASR-воркер: `transcribe` → событие `transcription.transcribe.done` / `.failed`. |
| [llm](services/llm) | LLM-воркер: `generate_report` → `llm.generate_report.done` / `.failed`. |
| [notifications](services/notifications) | Доставка уведомлений по каналам (сейчас stub: log + in_app). |
| [telegram-bot](services/telegram-bot) | Заготовка воркера Telegram (echo handler). |
| [libs/common](libs/common) | Общая библиотека: topology AMQP, retries, DLQ, reconnect. |
| Redis | В compose подключён; для бизнес-логики почти не используется (health ping). |
| RabbitMQ | Брокер команд и событий; durable queues / persistent messages. |
| Postgres | Единственное хранилище домена (`tovarishch`), доступ только у `core-api`. |

### Брокер: exchanges и очереди

| Exchange | Назначение |
|----------|------------|
| `logbook.commands` | команды воркерам (`{service}.{action}`) |
| `logbook.events` | результаты (`{service}.{action}.done` / `.failed`) |
| `*.dlx` | dead-letter для команд и событий |

| Очередь | Кто читает | Binding |
|---------|------------|---------|
| `transcription.commands` | transcription | `transcription.#`, `broadcast.#` |
| `llm.commands` | llm | `llm.#`, `broadcast.#` |
| `notifications.commands` | notifications | `notifications.#`, `broadcast.#` |
| `telegram_bot.commands` | telegram-bot | `telegram-bot.#`, `broadcast.#` |
| `platform.events` | **должен** core-api | `*.*.done`, `*.*.failed` |

Гарантии доставки на уровне брокера (см. [libs/common](libs/common)): durable queues, persistent messages, publisher confirms, `mandatory=True`, retries (`x-retry-count` ≤ 3), DLQ, `BrokerSupervisor` reconnect. Сообщения **не теряются из RabbitMQ**, пока жив брокер и объявлена топология — даже если consumer временно down.

### Целевой пайплайн документа (задумка)

1. UI загружает аудио → `core-api` сохраняет документ/asset в Postgres.
2. `core-api` публикует `transcription.transcribe` в брокер (не base64 в идеале — ссылка на object storage).
3. `transcription` пишет результат в `logbook.events`.
4. `core-api` **consume** `platform.events` → сохраняет текст в `transcriptions`.
5. `core-api` публикует `llm.generate_report`.
6. `llm` отвечает событием → `core-api` сохраняет отчёт в `reports`.
7. При инвайтах/событиях — `notifications.deliver` (и дальше Telegram/email).

Сейчас шаги 2–6 **разорваны**: воркеры умеют работать изолированно через `POST /api/v1/commands/...`, но доменное состояние из событий не обновляется.

## Где не хватает и чего

Критично для требования «сервисы взаимодействуют через брокер **с сохранением передаваемых данных**»:

| # | Пробел | Почему важно | Что нужно |
|---|--------|--------------|-----------|
| 1 | **Нет consumer `platform.events` в `core-api`** | Результаты ASR/LLM лежат в очереди брокера, но **не пишутся в Postgres**. Данные «сохранены» только в RabbitMQ, не в домене. | Вызвать `start_events_consumer` в lifespan `core-api`; маппить `*.done` / `*.failed` → таблицы `transcriptions` / `reports`. |
| 2 | **`core-api` не публикует команды ASR/LLM** | Загрузка документа не запускает пайплайн. Команды только через debug API gateway. | После commit в БД — `publish_command` (`transcription.transcribe`, `llm.generate_report`), лучше через **transactional outbox**. |
| 3 | **Нет transactional outbox** | `enqueue_notification_deliver` — best-effort: если брокер недоступен после commit, команда **тихо пропускается**. | Таблица outbox + poller/publisher; at-least-once с идемпотентностью на воркерах. |
| 4 | **Крупный payload в AMQP (`audio_base64`)** | Сообщения до ~12 MB; брокер — плохой object store. | Object storage (S3/MinIO) + в команде `storage_key` / `document_id`. |
| 5 | **Нет корреляции результата для клиента** | Gateway отвечает `queued`; UI не знает о completion. | Polling статуса документа / SSE / WebSocket после записи события в БД. |
| 6 | **`definitions.json` не подключён в Compose** | Политики max-length / `reject-publish` не применяются. | Смонтировать definitions или грузить через management API. |
| 7 | **`telegram-bot` — stub** | Токен в env есть, Bot API нет. | Реальный consumer + линковка аккаунтов. |
| 8 | **Каналы notifications — stub** | `deliver` только логирует `in_app`. | Email / Telegram / push поверх inbox в Postgres. |
| 9 | **Redis почти не используется** | Нет кэша correlation, сессий, rate-limit. | Либо задействовать, либо убрать из обязательных deps сервисов. |
| 10 | **Документация устаревала** | Root/STRUCTURE не отражали `core-api` + Postgres. | Этот README + README сервисов (ниже). |

**Итог:** инфраструктура брокера (topology, durability, DLQ, retries) уже близка к production; **замкнутый контур «команда → событие → запись в БД» отсутствует**. Без пункта 1–3 требование «сохранять передаваемые данные» между сервисами не выполняется на уровне домена.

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

Пример команды воркеру (результат смотреть в логах / в `platform.events`, пока нет consumer в core-api):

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
```

## Python-стандарт

В каждом сервисе: **uv**, ruff, mypy `--strict`, pytest.
