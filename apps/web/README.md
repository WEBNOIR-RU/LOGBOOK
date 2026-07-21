# apps/web — LOGBOOK UI

React 19 + Vite + Tailwind CSS фронтенд платформы ЛОГБУК.

## Что делает приложение

- Клиентский интерфейс рабочей области: auth, папки, документы, компания, поддержка
- Ходит **только по HTTP** в `api-gateway` (`/api/` проксируется)
- Создание файла с аудио → `POST /api/v1/workspaces/{id}/documents` → пайплайн ASR/LLM через брокер
- Пока документ в `processing`/`uploaded`, UI поллит `GET /documents/{id}` каждые 3с
- **Не использует** Redis / RabbitMQ напрямую

В production отдаётся через Nginx; в development — Vite HMR.

## Порты

| Режим | Порт на хосте | Внутри контейнера |
|-------|---------------|-------------------|
| Dev   | `5173` (`WEB_PORT`) | `5173` |
| Prod  | `80` (`PROD_WEB_PORT`) | `80` |

## Зависимости

- `api-gateway` — единственный backend entry

## Запуск (только Docker)

```bash
# из корня репозитория
docker compose -f docker-compose.yml -f docker-compose.dev.yml --profile web up --build web
```

Подробнее: [docs/runbooks/dev.md](../../docs/runbooks/dev.md).

## Стек

- React 19, TypeScript, Vite 7
- Tailwind CSS v4
- Motion (layout animations)
- React Router 7
