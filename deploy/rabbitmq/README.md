# deploy/rabbitmq

Runtime broker config for LOGBOOK.

| File | Purpose | В Compose |
|------|---------|-----------|
| `rabbitmq.conf` | heartbeat, `consumer_timeout` (2h), memory/disk alarms | **монтируется** |
| `definitions.json` | queue length policies (`reject-publish` when full) — import **after** broker is up | **монтируется** |

> **Важно:** не включать `management.load_definitions` в `rabbitmq.conf`. При загрузке definitions на старте RabbitMQ **не создаёт** `RABBITMQ_DEFAULT_USER`/`PASS` → логин `logbook` падает с `invalid credentials`.
>
> Политики после первого старта:
> `docker compose exec rabbitmq rabbitmqctl import_definitions /etc/rabbitmq/definitions.json`

Exchanges/queues/bindings объявляют сервисы через
`logbook_common.messaging.connect_broker` (idempotent on every connect):

- `logbook.commands` + per-worker `*.commands` + `*.commands.dlq`
- `logbook.events` + durable `platform.events` (+ DLQ)

После смены queue arguments (например DLX) или policies один раз сбросить volume `rabbitmq_data`.
