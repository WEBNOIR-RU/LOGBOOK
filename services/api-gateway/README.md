# services/api-gateway

Единая публичная HTTP-точка входа платформы LOGBOOK.

## Что делает сервис

- Принимает внешние HTTP-запросы с сети `edge`
- **Проксирует** domain/auth API в приватный `core-api` (`CORE_API_URL`)
- **Публикует команды** воркерам в RabbitMQ exchange `logbook.commands` (fire-and-forget, ответ `queued`)
- Объявляет полную AMQP-топологию при подключении (чтобы очереди/bindings существовали до старта воркеров)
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
| POST | `/api/v1/commands/{service}` | Поставить команду в брокер |
| * | `/api/v1/{path}` | Прокси в `core-api` (auth, workspaces, …) |

`{service}`: `transcription` \| `llm` \| `notifications` \| `telegram-bot`.

```bash
curl -s -X POST http://localhost:8080/api/v1/commands/transcription \
  -H 'content-type: application/json' \
  -d '{"action":"ping","payload":{}}'
```

## Брокер

- Publish only → `logbook.commands` с routing key `{service}.{action}`
- Envelope: `id`, `correlation_id`, `action`, `source`, `payload`
- События результатов **не** обрабатывает — это зона `core-api` (consumer `platform.events`)

## Зависимости

- RabbitMQ (обязательно для команд)
- Redis (сейчас health ping)
- `core-api` (для domain proxy)

## Чего не хватает

- Нет корреляции/`reply` для клиента после `queued` (статус документа должен приходить из `core-api` после записи события)
- Команды ASR/LLM через этот endpoint — отладочный путь; продакшен-оркестрация должна идти из `core-api` после commit в БД

## Запуск

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build api-gateway
```
