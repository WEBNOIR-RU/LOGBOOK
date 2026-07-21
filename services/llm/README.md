# services/llm

Воркер генерации отчётов (LLM) платформы LOGBOOK. Бизнес-трафик — **только через RabbitMQ**.

## Что делает сервис

- Читает очередь `llm.commands` (binding `llm.#`, `broadcast.#`)
- По `generate_report` вызывает RouterAI chat/completions и собирает markdown-отчёт
- Публикует `llm.generate_report.done` / `.failed` в `logbook.events`
- HTTP `/health` только на сети `backend`

В Postgres **не пишет**. Persist отчёта — через consumer событий в `core-api` (пока отсутствует).

## Команды

### `ping`

```bash
curl -s -X POST http://localhost:8080/api/v1/commands/llm \
  -H 'content-type: application/json' \
  -d '{"action":"ping","payload":{}}'
```

### `generate_report`

Payload: `transcript`, `system_prompt`, опционально `document_id`, `selected_sections`, `template_options`.

```bash
curl -s -X POST http://localhost:8080/api/v1/commands/llm \
  -H 'content-type: application/json' \
  -d '{
    "action":"generate_report",
    "payload":{
      "document_id":1,
      "transcript":"Обсудили сроки и бюджет.",
      "system_prompt":"Составь протокол встречи в Markdown."
    }
  }'
```

Смотреть результат: `docker compose logs -f llm` или `platform.events`.

## Env

`ROUTERAI_API_KEY`, `ROUTERAI_BASE_URL`, `ROUTERAI_LLM_MODEL`, `TEMPERATURE`, `RABBITMQ_URL`

## Чего не хватает

- Автозапуск из `core-api` после успешной транскрибации (цепочка events → command)
- Запись результата в таблицу `reports`
- Идемпотентность и версионирование отчёта по `document_id` / `correlation_id`

## Запуск

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build llm
```
