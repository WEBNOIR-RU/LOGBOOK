# services/llm

Воркер LLM-отчётов платформы LOGBOOK. Бизнес-трафик — **только через RabbitMQ**.

## Роль

- Consumer очереди `llm.commands`
- Генерация markdown-отчёта через RouterAI chat/completions (`action=generate_report`)
- Результат в `logbook.events` → routing key `llm.generate_report.done`
- HTTP `/health` только внутри Docker-сети `backend`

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

Смотреть результат: `docker compose logs -f llm` или consumer на `logbook.events`.

## Env

`ROUTERAI_API_KEY`, `ROUTERAI_BASE_URL`, `ROUTERAI_LLM_MODEL`, `TEMPERATURE`

## Запуск

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build llm
```
