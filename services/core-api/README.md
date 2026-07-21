# services/core-api

Доменный API платформы LOGBOOK: auth, рабочие пространства, документы, календарь, компании, inbox-уведомления. **Единственный владелец Postgres** (`tovarishch`).

## Что делает сервис

- HTTP API (доступен снаружи только через `api-gateway`)
- Auth: email OTP / JWT sessions, VK ID OAuth
- CRUD домена: workspaces, folders, documents, calendar, companies
- Inbox уведомлений в Postgres; после commit публикует в брокер `notifications.deliver`
- Подключается к RabbitMQ (`BrokerSupervisor`), объявляет topology
- **Не должен** ходить в воркеры по HTTP — только AMQP

## Стек

- FastAPI + SQLAlchemy 2 (async) + asyncpg
- Alembic; схема также документирована в [`docs/database/`](../../docs/database/)
- bcrypt + JWT (`python-jose`)
- `logbook-common` для messaging

## Сеть

Только `backend`. Порт на хост не публикуется. Gateway проксирует `/api/v1/*`.

## HTTP (через gateway)

Группы роутов (`/api/v1/...`):

| Группа | Примеры |
|--------|---------|
| Auth | login / refresh / logout, register OTP |
| VK | `/auth/vk/*` |
| Profile | `/me`, sessions, identities |
| Workspaces / folders / documents | список, детали, участники |
| Calendar | события календаря |
| Companies | компании пользователя |
| Notifications | accept / decline инвайтов |
| Health | `/health` (проверка БД) |

## Брокер (сейчас)

| Направление | Статус |
|-------------|--------|
| Publish `notifications.deliver` | Есть (`enqueue_notification_deliver`, best-effort) |
| Publish `transcription.transcribe` / `llm.generate_report` | **Нет** |
| Consume `platform.events` (`start_events_consumer`) | **Нет** — helper в `logbook-common` готов, в lifespan не вызывается |

Без consumer результаты воркеров **не сохраняются в доменные таблицы** (`transcriptions`, `reports`), хотя durable очередь `platform.events` их держит в RabbitMQ.

## Local (Compose)

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d postgres redis rabbitmq core-api api-gateway
./deploy/db/restore.sh
```

Дамп положить в `deploy/db/backups/` (gitignored). Schema reference: [`docs/database/`](../../docs/database/).

## Env (главное)

`DATABASE_URL`, `JWT_*`, `RABBITMQ_URL`, опционально `VK_*`.

## Чего не хватает (приоритет для сохранения данных через брокер)

1. **`start_events_consumer`** → писать `transcription.*.done/failed` и `llm.*.done/failed` в Postgres
2. **Публикация команд ASR/LLM** из доменных use-case (после сохранения asset/документа)
3. **Transactional outbox** вместо best-effort publish (сейчас при down брокера команда `deliver` теряется после commit)
4. Статус документа для UI (polling/SSE) на основе записей из событий

## Tests

```bash
cd services/core-api
uv sync
uv run pytest
uv run ruff check .
uv run mypy . --strict
```
