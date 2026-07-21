# services/notifications

Воркер доставки уведомлений платформы LOGBOOK. Бизнес-трафик — **только через RabbitMQ**.

## Что делает сервис

- Читает очередь `notifications.commands`
- `deliver` — side-channel доставка (email / Telegram / push в будущем)
- Сейчас: логирует и отвечает `delivered_channels: ["in_app"]` (inbox уже создан в Postgres сервисом `core-api`)
- `ping` — health echo
- Публикует `notifications.deliver.done` в `logbook.events`
- HTTP `/health` только на `backend`

Источник команд: `core-api` (`enqueue_notification_deliver` после инвайтов) или debug API gateway.

```bash
curl -s -X POST http://localhost:8080/api/v1/commands/notifications \
  -H 'content-type: application/json' \
  -d '{"action":"deliver","payload":{"notification_id":1,"user_id":2,"kind":"folder_invite"}}'
```

## Чего не хватает

- Реальные каналы: email, Telegram (через `telegram-bot`), push
- Идемпотентность доставки и статусы в БД
- На стороне `core-api`: transactional outbox — сейчас publish best-effort, при недоступности брокера команда после commit может не уйти

## Запуск

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build notifications
```
