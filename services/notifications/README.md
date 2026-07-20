# services/notifications

Воркер платформы LOGBOOK. Бизнес-трафик — **только через RabbitMQ**.

## Роль

- Consumer очереди `notifications.commands`
- Action `deliver` — best-effort доставка (сейчас log + ack; inbox уже в Postgres от core-api)
- Action `ping` — health echo
- HTTP `/health` только внутри Docker-сети

## Доступ снаружи

Нет. Команды через `api-gateway` или publish из `core-api`:

```bash
curl -s -X POST http://localhost:8080/api/v1/commands/notifications \
  -H 'content-type: application/json' \
  -d '{"action":"deliver","payload":{"notification_id":1,"user_id":2,"kind":"folder_invite"}}'
```

## Запуск

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build notifications
```
