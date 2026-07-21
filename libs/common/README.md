# libs/common (`logbook-common`)

Shared library for LOGBOOK Python microservices: settings, logging, RabbitMQ messaging.

## Что делает библиотека

| Модуль | Назначение |
|--------|------------|
| `settings` | `BaseServiceSettings` — Redis / RabbitMQ / port / log level |
| `logging` | JSON-логи в stdout |
| `messaging` | Topology exchanges/queues, publish/consume, retries, DLQ |
| `broker` | `BrokerSupervisor` — reconnect loop без рестарта процесса |
| `worker` | `boot_worker`, `publish_action_done` / `publish_action_failed` |

Ключевые helpers для **сохранения данных через брокер**:

- `publish_command` — команды в `logbook.commands`
- `publish_event` / `publish_action_done|failed` — результаты в `logbook.events`
- `start_events_consumer` — подписка на `platform.events` (**должен вызывать `core-api`**, сейчас не вызывается)

## Надёжность

- Durable queues + persistent messages + publisher confirms
- Отдельные publish / consume channels
- `mandatory=True` — unroutable publish → ошибка (не «тихий успех»)
- Очереди всех воркеров + `platform.events` объявляются при любом `connect_broker`
- Retries через header `x-retry-count` (до 3), затем DLQ
- `TransientBrokerError` для 429/5xx/network → requeue
- `prefetch_count=1`, heartbeat=30, `consumer_timeout=2h` в rabbitmq.conf

Inter-service async transport is **broker-only**. Persist домена — в Postgres через consumer событий в `core-api`, не из воркеров напрямую.

## Usage in a service

```toml
dependencies = ["logbook-common"]

[tool.uv.sources]
logbook-common = { path = "../../libs/common", editable = true }
```

## Checks

```bash
uv sync --all-extras
uv run ruff check .
uv run mypy . --strict
uv run pytest
```
