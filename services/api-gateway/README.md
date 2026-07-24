# services/api-gateway

Единая публичная HTTP-точка входа платформы LOGBOOK.

## Что делает сервис

- Принимает внешние HTTP-запросы с сети `edge`
- **Проксирует** domain/auth API в приватный `core-api` (`CORE_API_URL`)
- Объявляет AMQP-топологию при подключении (очереди/bindings до старта воркеров)
- **Не** принимает публичные HTTP-команды воркерам (команды идут только из core-api outbox)
- **Не вызывает воркеры по HTTP** и **не потребляет** `platform.events`

## Сеть

| Сеть | Зачем |
|------|--------|
| `edge` | Порт на хост (`GATEWAY_PORT`, по умолчанию 8080 → 8000) |
| `backend` | Redis, RabbitMQ, `core-api` |

## HTTP API

| Метод | Путь | Назначение |
|-------|------|------------|
| GET | `/health` | Liveness (+ ping Redis/RabbitMQ) |
| GET | `/api/v1/status` | Краткий статус gateway |
| * | `/api/v1/{path}` | Прокси в `core-api` (auth, workspaces, …) |

Worker commands are published by **core-api** via the transactional outbox — not via the gateway.

## CORS

Set `CORS_ORIGINS` to an explicit comma-separated list (never `*`). Cookies require credentials.

## Брокер

- Topology declare only (workers consume their queues)
- Envelope format is owned by `logbook_common.messaging`
