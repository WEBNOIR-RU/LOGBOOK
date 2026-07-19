# services/transcription

Воркер платформы LOGBOOK. Бизнес-трафик — **только через RabbitMQ**.

## Роль

- Живёт на приватной сети `backend` (порты на хост **не** публикуются)
- Consumer очереди команд, события в `logbook.events`
- HTTP `/health` доступен только внутри Docker-сети

## Доступ снаружи

Нет. Вход только через `api-gateway`:

```bash
curl -s -X POST http://localhost:8000/api/v1/commands/transcription   -H 'content-type: application/json'   -d '{"action":"ping","payload":{}}'
```

## Запуск

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build transcription
```
