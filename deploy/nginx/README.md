# deploy/nginx

Хостовый reverse proxy (точки входа с интернета).

| Файл | Назначение |
|------|------------|
| `host-edge.conf.example` | Nginx: `log-book.tech` → `:8090`, `app.log-book.tech` → `:8088`, `admin.log-book.tech` → `:8089` |

Внутри Compose:
- контейнер `landing` проксирует `/api/business-request` на `landing-contact`
- контейнер `web` проксирует `/api/` на `api-gateway`
- контейнер `admin` проксирует `/api/` на `admin-api`

`api-gateway`, `admin-api` и `landing-contact` в prod **не** публикуются на хост.

См. [docs/runbooks/prod.md](../../docs/runbooks/prod.md) и [cicd.md §10](../../docs/runbooks/cicd.md).
