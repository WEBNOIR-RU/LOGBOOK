# apps/web — LOGBOOK UI

React 19 + Vite + Tailwind CSS фронтенд платформы ЛОГБУК.

## Что делает приложение

- Клиентский интерфейс рабочей области: auth, папки, документы, компания, поддержка
- Ходит **только по HTTP** в `api-gateway` (`/api/` проксируется)
- Создание файла с аудио → `POST /api/v1/workspaces/{id}/documents` → пайплайн ASR/LLM через брокер
- Пока документ в `processing`/`uploaded`, UI поллит `GET /documents/{id}` каждые ~2.5с
- **Не использует** Redis / RabbitMQ напрямую

| Режим | Как отдаётся | Порт хоста |
|-------|--------------|------------|
| **Production** | Nginx + статика `dist/` | `PROD_WEB_PORT` (по умолчанию `80`) |
| Development | Vite HMR | `WEB_PORT` (`5173`) |

На проде **нельзя** запускать `target: development` / `npm run dev` в контейнере.

## Production (Docker)

```bash
# из корня репозитория
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build web
# или полный стек:
make up-prod
./deploy/scripts/deploy-prod.sh web
```

Проверка, что это nginx, а не Vite:

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml exec web \
  wget -qO- http://127.0.0.1/health
docker inspect "$(docker compose -f docker-compose.yml -f docker-compose.prod.yml ps -q web)" \
  --format '{{.Config.Cmd}} {{index .Config.Labels "logbook.web.mode"}}'
# ожидается: [nginx -g daemon off;] production
```

В письмах задайте `PUBLIC_APP_URL` на публичный URL фронта (`https://…`), не `localhost:5173`.

## Development (Docker)

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml --profile web up --build web
```

Подробнее: [docs/runbooks/dev.md](../../docs/runbooks/dev.md), [docs/runbooks/prod.md](../../docs/runbooks/prod.md).

## Стек

- React 19, TypeScript, Vite 7
- Tailwind CSS v4
- Motion (layout animations)
- React Router 7
