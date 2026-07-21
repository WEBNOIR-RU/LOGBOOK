# Dev runbook

Запуск платформы LOGBOOK в development **только через Docker**.

## Сеть и периметр

| Сеть | Кто | Порты на хост |
|------|-----|---------------|
| `edge` | `web`, `api-gateway` | да (`5173`, `8080`) |
| `backend` | Redis, RabbitMQ, Postgres, `core-api`, воркеры | **нет** |

Снаружи нельзя достучаться до transcription / llm / notifications / telegram-bot / core-api / Redis / RabbitMQ / Postgres.
Единственный API-вход — `api-gateway`. UI — `web`. Domain HTTP: gateway → `core-api`. Асинхронные воркеры — **только через RabbitMQ**.

Результаты воркеров попадают в durable `platform.events`; запись в Postgres появится, когда `core-api` подключит `start_events_consumer` (см. корневой README, раздел «Где не хватает»).

## Prerequisites

```bash
cp .env.example .env
```

## Поднять стек

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build
# или
make up-dev
```

## URL (хост)

| Компонент | URL |
|-----------|-----|
| Web (Vite) | http://localhost:5173 |
| API Gateway | http://localhost:8080/health |
| Gateway status | http://localhost:8080/api/v1/status |

RabbitMQ Management / Redis с хоста недоступны. Для отладки:

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml exec rabbitmq rabbitmq-diagnostics ping
docker compose -f docker-compose.yml -f docker-compose.dev.yml logs -f transcription
```

## Пример команды через API

```bash
# ping (echo event)
curl -s -X POST http://localhost:8080/api/v1/commands/transcription \
  -H 'content-type: application/json' \
  -d '{"action":"ping","payload":{"hello":true}}'

# ASR (RouterAI) — результат в logbook.events: transcription.transcribe.done
B64=$(base64 -w0 /path/to/meeting.m4a)
curl -s -X POST http://localhost:8080/api/v1/commands/transcription \
  -H 'content-type: application/json' \
  -d "{\"action\":\"transcribe\",\"payload\":{\"filename\":\"meeting.m4a\",\"audio_base64\":\"$B64\",\"document_id\":1}}"

# LLM report — результат: llm.generate_report.done
curl -s -X POST http://localhost:8080/api/v1/commands/llm \
  -H 'content-type: application/json' \
  -d '{"action":"generate_report","payload":{"document_id":1,"transcript":"...","system_prompt":"Составь протокол"}}'
```

Логи воркеров / events:

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml logs -f transcription llm
```

В `.env` для ASR нужен `ROUTERAI_API_KEY` (и при желании `ROUTERAI_MODEL`).  
Для отчётов LLM — `DEEPSEEK_API_KEY` (официальный [platform.deepseek.com](https://platform.deepseek.com/)).  
Без ключа health = `degraded`, команды вернут `ok: false` в event.

### Очереди и DLQ

Команды → durable `transcription.commands` / `llm.commands` (и т.д.).
Результаты → durable `platform.events` (`*.done` / `*.failed`), даже если
core-api ещё не слушает.

При исчерпании retries (header `x-retry-count`, max 3) сообщение уходит в
`*.commands.dlq` / `platform.events.dlq`.

`BrokerSupervisor` в gateway и воркерах переподключается сам при обрыве.

После смены аргументов очередей (DLX и т.п.) один раз сбросьте volume:

```bash
docker compose down
docker volume rm logbook_rabbitmq_data
docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build
```

## Lint / tests (хост + uv)

```bash
make sync
make lint
make test
```

## Календарь

События хранятся в Postgres (`calendar_events`, scopes `personal` / `company`) и отдаются через:

- `GET/POST /api/v1/workspaces/{id}/calendar-events`
- `PATCH/DELETE /api/v1/calendar-events/{id}`

Протоколы и файлы в UI календаря — это `documents` workspace, размеченные по `created_at` (не FK к событию).

После обновления кода примените миграцию:

```bash
docker compose exec core-api alembic upgrade head
# или локально из services/core-api:
uv run alembic upgrade head
```

## VK ID OAuth

Настройка приложения и переменных: [vk-id.md](./vk-id.md).
