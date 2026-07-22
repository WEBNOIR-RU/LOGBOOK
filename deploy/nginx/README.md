# deploy/nginx

Хостовый reverse proxy (одна точка входа с интернета).

| Файл | Назначение |
|------|------------|
| `host-edge.conf.example` | Nginx site: `:443` → `127.0.0.1:8088` (Docker `web`) |

Внутри Compose контейнер `web` уже проксирует `/api/` на `api-gateway`.  
`api-gateway` в prod **не** публикуется на хост.

См. [docs/runbooks/prod.md](../../docs/runbooks/prod.md) и [cicd.md §10](../../docs/runbooks/cicd.md).
