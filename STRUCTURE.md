# Repository layout

Naming follows a common system-design monorepo split.

```text
logbook/
├── apps/                 # Client apps (browser UI)
│   ├── web/              # Product SPA (app.log-book.tech)
│   └── admin/            # Platform admin SPA (admin.log-book.tech)
├── services/             # Microservices (independently deployable)
    ├── api-gateway/      # Edge HTTP API (public entry for app)
    ├── core-api/         # Domain + auth + Postgres (private)
    ├── admin-api/        # Platform admin API (SQL console, users, analytics)
    ├── transcription/    # ASR worker (RabbitMQ)
    ├── llm/              # LLM worker (RabbitMQ)
    ├── telegram-bot/     # Telegram worker stub (RabbitMQ)
    └── notifications/    # Notification delivery worker (RabbitMQ)
├── libs/                 # Shared libraries (not deployable alone)
│   └── common/           # Python shared code (settings, messaging)
├── deploy/               # Deployment artifacts (how we ship)
│   ├── docker/           # Dockerfiles
│   ├── nginx/            # Host edge TLS examples
│   ├── rabbitmq/         # Broker conf (+ definitions policies)
│   └── scripts/          # Prod deploy / remote CD
├── docs/                 # Human docs / runbooks
├── docker-compose.yml
├── docker-compose.dev.yml
└── docker-compose.prod.yml
```

## Why these names

| Name | Meaning |
|------|---------|
| **apps** | User-facing applications |
| **services** | Backend microservices / workers |
| **libs** | Reusable libraries imported by services |
| **deploy** | Packaging & runtime wiring (Docker, broker) — not business logic |
| **docs** | Documentation |

## Networks (runtime)

| Network | Role |
|---------|------|
| `edge` | Public: `web`, `admin`, `api-gateway`, `admin-api` |
| `backend` | Private: Redis, RabbitMQ, Postgres, `core-api`, workers |

## Communication rule

- Sync domain HTTP: browser → `api-gateway` → `core-api`
- Admin panel HTTP: browser → `admin` nginx → `admin-api` → Postgres
- Async work between services: **RabbitMQ only** (`logbook.commands` / `logbook.events`)
- Durable domain state: **Postgres via core-api** (workers must not write DB directly; results go through events → core-api consumer). Admin-api may read/write Postgres for operator tooling with audit logging.
