# deploy/rabbitmq

Runtime broker config for LOGBOOK.

| File | Purpose |
|------|---------|
| `rabbitmq.conf` | heartbeat, `consumer_timeout` (2h for ASR/LLM), memory/disk alarms |
| `definitions.json` | queue length policies (`reject-publish` when full) |

Exchanges/queues/bindings are still declared by services via
`logbook_common.messaging.connect_broker` (idempotent on every connect):

- `logbook.commands` + per-worker `*.commands` + `*.commands.dlq`
- `logbook.events` + durable `platform.events` (+ DLQ) so `*.done` / `*.failed`
  are **never dropped** when core-api is down

Compose mounts these files into the RabbitMQ container. After changing
queue arguments (e.g. DLX), reset the `rabbitmq_data` volume once.
