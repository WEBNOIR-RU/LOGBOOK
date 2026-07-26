# services/core-api

Доменный API платформы LOGBOOK: auth, рабочие пространства, документы, календарь, компании, inbox-уведомления. **Единственный владелец Postgres** (`tovarishch`) и **единственный consumer** очереди `platform.events`.

## Что делает сервис

- HTTP API (снаружи только через `api-gateway`)
- Auth: email OTP / JWT sessions, VK ID OAuth
- CRUD домена + **загрузка аудио** → пайплайн ASR → LLM через брокер
- Transactional **outbox** (`outbox_messages`): команды в RabbitMQ публикуются после commit
- Consume `platform.events`: пишет `transcriptions` / `reports`, при успехе ASR ставит `llm.generate_report` в outbox
- Shared media (`MEDIA_ROOT`, volume `media_data`) — байты аудио и аватары (`avatars/{user_id}/avatar.webp`); в AMQP уходит `storage_key`

## Брокер / пайплайн

```text
POST /workspaces/{id}/documents (multipart audio)
  → Postgres: document + asset + transcription(processing) + report(pending)
  → outbox: transcription.transcribe {document_id, storage_key, filename}
  → publisher → logbook.commands
  → transcription worker → *.done
  → core-api events consumer → transcriptions + outbox llm.generate_report
  → llm worker → *.done
  → core-api → reports + document.status=ready
```

Уведомления: invite → outbox `notifications.deliver` (тот же механизм).

## HTTP (через gateway)

| Метод | Путь | Назначение |
|-------|------|------------|
| POST | `/workspaces/{id}/documents` | multipart: `title`, `audio`, опц. `folder_id`, `report_type_id` |
| POST | `/documents/{id}/process` | перезапуск ASR→LLM |
| GET | `/documents/{id}` | статус + transcription/report |
| POST | `/me/avatar` | multipart `file` → 256×256 WebP в `MEDIA_ROOT/avatars/` |
| DELETE | `/me/avatar` | удалить аватар |
| GET | `/users/{id}/avatar` | отдать WebP (публично для `<img src>`) |
| … | auth, workspaces, calendar, companies, notifications | как раньше |

Аватары бэкапятся вместе с медиа при `include_media=true` в admin-api (не класть в SQL/base64).

## Env

`DATABASE_URL`, `JWT_*`, `RABBITMQ_URL`, `MEDIA_ROOT` (default `/data/media`), `OUTBOX_POLL_SECONDS`, опц. `VK_*`.

## Local (Compose)

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d postgres redis rabbitmq core-api api-gateway transcription llm
# Empty DB: core-api runs `alembic upgrade head` (baseline DDL + seeds).
```

## Tests

```bash
cd services/core-api
uv sync --all-extras
uv run pytest
uv run ruff check .
uv run mypy src/core_api/events.py src/core_api/outbox.py --strict
```
