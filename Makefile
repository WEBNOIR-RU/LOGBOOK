COMPOSE_DEV = docker compose -f docker-compose.yml -f docker-compose.dev.yml
# Prod overlay resets web profiles — frontend is always nginx production.
COMPOSE_PROD = docker compose -f docker-compose.yml -f docker-compose.prod.yml

.PHONY: up-dev down-dev logs-dev up-prod down-prod logs-prod lint test sync env db-migrate db-migrate-prod ci deploy-prod

env:
	@test -f .env || cp .env.example .env
	@echo ".env ready"

up-dev: env
	$(COMPOSE_DEV) up --build

down-dev:
	$(COMPOSE_DEV) down

logs-dev:
	$(COMPOSE_DEV) logs -f

up-prod: env
	$(COMPOSE_PROD) up -d --build

down-prod:
	$(COMPOSE_PROD) down

logs-prod:
	$(COMPOSE_PROD) logs -f

db-migrate:
	$(COMPOSE_DEV) exec -T core-api alembic upgrade head

db-migrate-prod:
	$(COMPOSE_PROD) exec -T core-api alembic upgrade head

sync:
	@for d in libs/common services/*; do \
		echo "==> uv sync $$d"; \
		(cd $$d && uv sync --all-extras --all-groups); \
	done

lint:
	@for d in libs/common services/*; do \
		echo "==> ruff/mypy $$d"; \
		(cd $$d && uv run ruff check . && uv run ruff format --check . && uv run mypy . --strict); \
	done

test:
	@for d in libs/common services/*; do \
		echo "==> pytest $$d"; \
		(cd $$d && uv run pytest); \
	done

ci: sync lint test
	@echo "==> web build"
	@(cd apps/web && npm ci && npm run build)
	@echo "==> admin build"
	@(cd apps/admin && npm ci && npm run build)
	@echo "==> landing build"
	@(cd apps/landing && npm ci && npm run build)

deploy-prod:
	./deploy/scripts/deploy-prod.sh $(ARGS)
