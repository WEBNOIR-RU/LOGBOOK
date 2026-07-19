# Repository layout

Naming follows a common system-design monorepo split.

```text
logbook/
├── apps/                 # Client apps (browser UI, future mobile/admin)
│   └── web/
├── services/             # Microservices (independently deployable)
│   ├── api-gateway/      # Edge API (only public HTTP API)
│   ├── transcription/
│   ├── llm/
│   ├── telegram-bot/
│   └── notifications/
├── libs/                 # Shared libraries (not deployable alone)
│   └── common/           # Python shared code (settings, messaging)
├── deploy/               # Deployment artifacts (how we ship)
│   ├── docker/           # Dockerfiles
│   └── rabbitmq/         # Broker definitions (future)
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
| **deploy** | Packaging & runtime wiring (Docker, broker config) — not business logic |
| **docs** | Documentation |

## Networks (runtime)

| Network | Role |
|---------|------|
| `edge` | Public: `web`, `api-gateway` |
| `backend` | Private: Redis, RabbitMQ, workers |
