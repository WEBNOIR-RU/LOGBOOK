# services/transcription

Воркер ASR (speech-to-text) платформы LOGBOOK. Весь бизнес-трафик — **только через RabbitMQ**.

## Что делает сервис

- Читает очередь `transcription.commands` (binding `transcription.#`, `broadcast.#`)
- Выполняет `transcribe` через RouterAI Whisper (длинные файлы режет pydub)
- Публикует результат в `logbook.events`: `transcription.transcribe.done` или `.failed`
- HTTP `/health` и `/metrics` — только внутри сети `backend` (не публичный API)

Сервис **не пишет в Postgres**. Сохранение текста транскрипции в домен — обязанность consumer'а `platform.events` в `core-api` (пока не подключён).

## Команды

### `ping`

Echo для проверки очереди.

```bash
curl -s -X POST http://localhost:8080/api/v1/commands/transcription \
  -H 'content-type: application/json' \
  -d '{"action":"ping","payload":{}}'
```

### `transcribe`

Payload: `document_id`, `filename`, и **`storage_key`** (предпочтительно) или `audio_base64` (debug).

Аудио по `storage_key` читается из shared `MEDIA_ROOT` (volume с `core-api`).

Лимит: ~100 MB (чанкование для RouterAI). Результат — event с `ok`, `text`, `language`, `elapsed`, `chunks`.

```bash
# debug (base64); в проде команды идут из core-api outbox со storage_key
B64=$(base64 -w0 meeting.m4a)
curl -s -X POST http://localhost:8080/api/v1/commands/transcription \
  -H 'content-type: application/json' \
  -d "{\"action\":\"transcribe\",\"payload\":{\"filename\":\"meeting.m4a\",\"audio_base64\":\"$B64\",\"document_id\":1}}"
```

Результаты потребляет `core-api` (`platform.events` → таблица `transcriptions`).

## Env

`ROUTERAI_API_KEY`, `ROUTERAI_BASE_URL`, `ROUTERAI_MODEL`, `TEMPERATURE`, `RABBITMQ_URL`, `MEDIA_ROOT`

## Чего не хватает

- Связка с `core-api`: команда должна приходить после сохранения документа, результат — в таблицу `transcriptions`
- Object storage вместо `audio_base64` в теле AMQP-сообщения
- Идемпотентность обработки по `correlation_id` / `document_id` на стороне домена

## Запуск

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build transcription
```
