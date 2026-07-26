# services/llm

Воркер генерации отчётов (LLM) платформы LOGBOOK. Бизнес-трафик — **только через RabbitMQ**.

Основная модель: **DeepSeek** напрямую через официальный API  
(`https://api.deepseek.com`, ключ с [platform.deepseek.com](https://platform.deepseek.com/)).  
Модель по умолчанию: `deepseek-v4-flash` (`DEEPSEEK_MODEL`).
После 2026-07-24 имена `deepseek-chat` / `deepseek-reasoner` не работают;
клиент шлёт `thinking: disabled` (как старый `deepseek-chat`).

## Что делает сервис

- Читает очередь `llm.commands` (binding `llm.#`, `broadcast.#`)
- По `generate_report` вызывает DeepSeek chat/completions и собирает markdown-отчёт
- Публикует `llm.generate_report.done` / `.failed` в `logbook.events`
- HTTP `/health` только на сети `backend`

В Postgres **не пишет**. Persist отчёта — через consumer событий в `core-api`.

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

`DEEPSEEK_API_KEY`, `DEEPSEEK_BASE_URL` (default `https://api.deepseek.com`),
`DEEPSEEK_MODEL` (default `deepseek-v4-flash`), `TEMPERATURE`, `RABBITMQ_URL`

## Запуск

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build llm
```
