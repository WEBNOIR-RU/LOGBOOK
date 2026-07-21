# deploy/rabbitmq

Runtime broker config for LOGBOOK.

| File | Purpose | В Compose |
|------|---------|-----------|
| `rabbitmq.conf` | heartbeat, `consumer_timeout` (2h), memory/disk alarms, `management.load_definitions` | **монтируется** |
| `definitions.json` | queue length policies (`reject-publish` when full) | **монтируется** |

Exchanges/queues/bindings объявляют сервисы через
`logbook_common.messaging.connect_broker` (idempotent on every connect):

- `logbook.commands` + per-worker `*.commands` + `*.commands.dlq`
- `logbook.events` + durable `platform.events` (+ DLQ)

После смены queue arguments (например DLX) или policies один раз сбросить volume `rabbitmq_data`.
