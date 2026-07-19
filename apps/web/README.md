# apps/web — LOGBOOK UI

React 19 + Vite + Tailwind CSS фронтенд платформы ЛОГБУК.

## Роль

Клиентский интерфейс рабочей области (папки, файлы, компания, поддержка).
В production отдаётся через Nginx; в development — Vite HMR.

## Порты

| Режим | Порт на хосте | Внутри контейнера |
|-------|---------------|-------------------|
| Dev   | `5173` (`WEB_PORT`) | `5173` |
| Prod  | `80` (`PROD_WEB_PORT`) | `80` |

## Зависимости

- `api-gateway` — HTTP API (`/api/` проксируется Nginx в prod)
- Redis / RabbitMQ — не использует напрямую

## Запуск (только Docker)

```bash
# из корня репозитория
docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build web
```

Подробнее: [docs/runbooks/dev.md](../../docs/runbooks/dev.md).

## Стек

- React 19, TypeScript, Vite 7
- Tailwind CSS v4
- Motion (layout animations)
- React Router 7
