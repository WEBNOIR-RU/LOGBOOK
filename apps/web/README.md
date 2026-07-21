# apps/web — LOGBOOK UI

React 19 + Vite + Tailwind CSS фронтенд платформы ЛОГБУК.

## Что делает приложение

- Клиентский интерфейс рабочей области: auth, папки, документы, компания, поддержка
- Ходит **только по HTTP** в `api-gateway` (`/api/` проксируется)
- **Не использует** Redis / RabbitMQ напрямую — асинхронные воркеры для UI прозрачны через статусы domain API

В production отдаётся через Nginx; в development — Vite HMR.

## Порты

| Режим | Порт на хосте | Внутри контейнера |
|-------|---------------|-------------------|
| Dev   | `5173` (`WEB_PORT`) | `5173` |
| Prod  | `80` (`PROD_WEB_PORT`) | `80` |

## Зависимости

- `api-gateway` — единственный backend entry

## Чего не хватает (связь с брокером)

- UI не вызывает `/api/v1/commands/*` — пайплайн ASR/LLM должен идти через domain API `core-api` и отражаться в статусе документа
- Пока `core-api` не пишет результаты из `platform.events` в БД, UI не может надёжно показать готовый транскрипт/отчёт из воркеров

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
