# services/transcription

Воркер ASR платформы LOGBOOK. Бизнес-трафик — **только через RabbitMQ**.

## Роль

- Consumer очереди `transcription.commands`
- Транскрибация через RouterAI Whisper (`action=transcribe`)
- Результат в `logbook.events` → routing key `transcription.transcribe.done`
- HTTP `/health` и `/metrics` только внутри Docker-сети `backend`

## Команды

### `ping`

```bash
curl -s -X POST http://localhost:8080/api/v1/commands/transcription \
  -H 'content-type: application/json' \
  -d '{"action":"ping","payload":{}}'
```

### `transcribe`

Payload: `filename`, `audio_base64`, опционально `document_id`.

Лимит: ~12 MB сырых байт после decode. Результат — event с `ok`, `text`, `language`, `elapsed`, `chunks`.

```bash
B64=$(base64 -w0 meeting.m4a)
curl -s -X POST http://localhost:8080/api/v1/commands/transcription \
  -H 'content-type: application/json' \
  -d "{\"action\":\"transcribe\",\"payload\":{\"filename\":\"meeting.m4a\",\"audio_base64\":\"$B64\",\"document_id\":1}}"
```

Смотреть результат: `docker compose logs -f transcription` или consumer на `logbook.events`.

## Env

`ROUTERAI_API_KEY`, `ROUTERAI_BASE_URL`, `ROUTERAI_MODEL`, `TEMPERATURE`

## Запуск

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build transcription
```
