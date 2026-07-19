# libs/common

Shared library (`logbook-common`) for LOGBOOK microservices.

## Contents

- `BaseServiceSettings` — Redis / RabbitMQ / port / log level
- `configure_logging` — JSON logs to stdout
- `messaging` / `worker` — RabbitMQ topology (`logbook.commands` / `logbook.events`)

Inter-service transport is **broker-only**.

## Usage in a service

```toml
dependencies = ["logbook-common"]

[tool.uv.sources]
logbook-common = { path = "../../libs/common", editable = true }
```

## Checks

```bash
uv sync --all-extras
uv run ruff check .
uv run mypy . --strict
uv run pytest
```
