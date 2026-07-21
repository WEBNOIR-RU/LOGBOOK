# deploy/rabbitmq

Runtime broker config for LOGBOOK.

| File | Purpose | В Compose |
|------|---------|-----------|
| `rabbitmq.conf` | heartbeat, `consumer_timeout` (2h for ASR/LLM), memory/disk alarms | **монтируется** |
| `definitions.json` | queue length policies (`reject-publish` when full) | **не монтируется** — политики сейчас не применяются |

Exchanges/queues/bindings объявляют сервисы через
`logbook_common.messaging.connect_broker` (idempotent on every connect):

- `logbook.commands` + per-worker `*.commands` + `*.commands.dlq`
- `logbook.events` + durable `platform.events` (+ DLQ) — `*.done` / `*.failed`
  не дропаются, пока consumer (`core-api`) временно down

После смены queue arguments (например DLX) один раз сбросить volume `rabbitmq_data`.

## Чего не хватает

- Подключить `definitions.json` (management definitions load или образ с init)
- Мониторинг глубины `platform.events` / DLQ (иначе «сохранённые» сообщения копятся незаметно, пока нет consumer)
