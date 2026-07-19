# services/api-gateway

Единая HTTP-точка входа платформы LOGBOOK (API Gateway).

## Роль

- Принимает внешние HTTP-запросы
- Публикует команды в RabbitMQ (`logbook.commands`)
- **Не ходит в воркеры по HTTP** — только брокер
- Redis: кэш / будущие токены

## Сеть

Единственный HTTP API на сети `edge` (порт `8000` на хост).
Воркеры / Redis / RabbitMQ — только `backend`, с хоста недоступны.

## API (stub)

```bash
# статус
GET /api/v1/status

# поставить команду в очередь воркера
POST /api/v1/commands/{transcription|llm|notifications|telegram-bot}
{"action":"ping","payload":{}}
```

## Зависимости

- Redis, RabbitMQ
- Воркеры подключаются к брокеру самостоятельно

## Запуск

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build api-gateway
```
