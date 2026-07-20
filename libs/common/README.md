# libs/common

Shared library (`logbook-common`) for LOGBOOK microservices.

## Contents

- `BaseServiceSettings` — Redis / RabbitMQ / port / log level
- `configure_logging` — JSON logs to stdout
- `messaging` / `worker` / `broker` — RabbitMQ topology + reconnect supervisor
- `start_events_consumer` — подписка на completion events (для core-api)
- `publish_action_done` / `publish_action_failed` — единый формат ответов воркеров

## Надёжность команд и событий

- Durable queues + persistent messages + publisher confirms
- Отдельные publish / consume channels
- `mandatory=True` — unroutable publish → ошибка (не «тихий успех»)
- Очереди всех воркеров + `platform.events` объявляются при любом
  `connect_broker` (в т.ч. gateway) — задачи и `*.done` не теряются,
  если consumer временно down
- Retries через header `x-retry-count` (до 3), затем DLQ
- `TransientBrokerError` для 429/5xx/network → requeue
- `BrokerSupervisor` — авто-reconnect без рестарта процесса
- `prefetch_count=1`, heartbeat=30, `consumer_timeout=2h` в rabbitmq.conf

Inter-service transport is **broker-only**.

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
