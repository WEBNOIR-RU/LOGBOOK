# CI/CD — настройка сервера и деплоя

Полный пайплайн: **CI** (lint / tests / smoke) на GitHub Actions → при успехе на `main`/`master` **CD** по SSH на VPS с Docker Compose.

Деплой **пересобирает только изменённые сервисы**. Если `docker compose build` падает — **текущие контейнеры не трогаются**. Если контейнер поднялся, но health-check не прошёл — скрипт **откатывает образ** на `:predeploy`.

Подробности скриптов: [`deploy/scripts/`](../../deploy/scripts/).

---

## Что происходит при push в main

1. GitHub Actions гоняет CI (Python matrix, web build, compose smoke).
2. Если CI зелёный — job `Deploy production` по SSH:
   - `git fetch` + fast-forward на сервере;
   - определяет список сервисов по diff (`detect-changed-services.sh`);
   - тегает текущие образы как `:predeploy`;
   - `docker compose build` только нужных сервисов;
   - `up -d --wait` + health gateway/web;
   - при ошибке health — restore `:predeploy`.

PR **не** деплоятся — только проверки.

---

## 1. Требования к серверу

| | Минимум (для старта) | Комфортно |
|--|----------------------|-----------|
| ОС | Ubuntu 22.04/24.04 LTS | то же |
| RAM | 4 GB | 8 GB+ |
| CPU | 2 vCPU | 4 vCPU |
| Диск | 40 GB SSD | 80 GB+ |
| Сеть | публичный IP, порты 22 / 80 / 443 | + firewall |

Нужны: Docker Engine + Compose plugin v2, git, curl.

---

## 2. Установка Docker и базовых пакетов

Под root или через `sudo`:

```bash
apt-get update
apt-get install -y ca-certificates curl git ufw

install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg \
  -o /etc/apt/keyrings/docker.asc
chmod a+r /etc/apt/keyrings/docker.asc

. /etc/os-release
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] \
https://download.docker.com/linux/ubuntu ${VERSION_CODENAME} stable" \
  > /etc/apt/sources.list.d/docker.list

apt-get update
apt-get install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin

docker version
docker compose version
```

---

## 3. Пользователь для деплоя

Не деплойте от `root`. Отдельный пользователь с доступом к Docker:

```bash
adduser --disabled-password --gecos "" deploy
usermod -aG docker deploy
mkdir -p /home/deploy/.ssh
chmod 700 /home/deploy/.ssh
```

На **своей машине** сгенерируйте ключ только для CI (без passphrase — GitHub Secrets так проще):

```bash
ssh-keygen -t ed25519 -f logbook-deploy -C "github-actions-logbook" -N ""
```

На сервере:

```bash
# вставьте содержимое logbook-deploy.pub
nano /home/deploy/.ssh/authorized_keys
chown -R deploy:deploy /home/deploy/.ssh
chmod 600 /home/deploy/.ssh/authorized_keys
```

Проверка с локальной машины:

```bash
ssh -i logbook-deploy deploy@YOUR_SERVER_IP 'docker ps'
```

Рекомендуется запретить парольный SSH и root-login в `/etc/ssh/sshd_config`:

```text
PasswordAuthentication no
PermitRootLogin no
```

затем `systemctl reload ssh`.

---

## 4. Firewall

```bash
ufw default deny incoming
ufw default allow outgoing
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
# api-gateway с хоста наружу нужен только если не идёте через web/nginx:
# ufw allow 8000/tcp
ufw enable
ufw status
```

В prod UI (`web`) проксирует `/api/` на `api-gateway` внутри Docker-сети — снаружи достаточно **80/443**.

---

## 5. Клон репозитория и первый запуск

```bash
sudo mkdir -p /opt/logbook
sudo chown deploy:deploy /opt/logbook
sudo -u deploy -i

cd /opt/logbook
git clone git@github.com:YOUR_ORG/logbook.git .
# или HTTPS + deploy key / credential helper
```

Deploy-ключ GitHub (read-only) для клона, если репозиторий private:

1. GitHub → repo → Settings → Deploy keys → Add (`logbook-deploy.pub` или отдельный read-only ключ).
2. На сервере: `~/.ssh/config` для `github.com` с этим ключом.

Создайте `.env` **только на сервере** (не коммитьте):

```bash
cp .env.example .env
nano .env
```

Обязательно смените в production:

| Переменная | Зачем |
|------------|--------|
| `JWT_SECRET` | длинная случайная строка |
| `POSTGRES_PASSWORD` / `DATABASE_URL` | пароль БД |
| `RABBITMQ_PASSWORD` / `RABBITMQ_URL` | пароль брокера |
| `ROUTERAI_API_KEY` | транскрипция (Whisper) |
| `DEEPSEEK_API_KEY` | LLM-отчёты (официальный DeepSeek) |
| `PUBLIC_APP_URL` | URL фронта для кнопок в письмах |
| `SMTP_*` | исходящая почта (OTP + инвайты) |
| `VK_*` | OAuth, если используете |
| `ENVIRONMENT` | `production` |
| `PROD_WEB_PORT` | обычно `80` |
| `PROD_GATEWAY_PORT` | обычно `8000` (можно не публиковать наружу) |
| `VK_REDIRECT_URI` / `VK_FRONTEND_COMPLETE_URL` | публичные URL вашего домена |

Первый подъём стека:

```bash
chmod +x deploy/scripts/*.sh
docker compose -f docker-compose.yml -f docker-compose.prod.yml --profile web up -d --build
# или
./deploy/scripts/deploy-prod.sh ALL

curl -sS http://127.0.0.1/health
curl -sS http://127.0.0.1:8000/health
docker compose -f docker-compose.yml -f docker-compose.prod.yml --profile web ps
```

---

## 6. Secrets в GitHub

1. Repo → **Settings → Environments → New environment** → имя ровно `production`.
2. (Опционально) Protection rules: required reviewers перед деплоем.
3. Environment secrets:

| Secret | Пример | Описание |
|--------|--------|----------|
| `DEPLOY_HOST` | `203.0.113.10` | IP или hostname |
| `DEPLOY_USER` | `deploy` | SSH-пользователь |
| `DEPLOY_SSH_KEY` | содержимое `logbook-deploy` (private) | целиком, включая `BEGIN/END` |
| `DEPLOY_PATH` | `/opt/logbook` | путь к клону |
| `DEPLOY_PORT` | `22` | опционально, если не 22 |

`DEPLOY_SSH_KEY` — **приватный** ключ. Публичный только в `authorized_keys` на сервере.

---

## 7. Проверка CD

1. Сделайте пустой коммит или мелкий fix в `main`.
2. Actions → workflow **CI/CD**: должны пройти `python` / `web` / `compose-smoke`, затем **Deploy production**.
3. На сервере:

```bash
cd /opt/logbook
git log -1 --oneline
docker compose -f docker-compose.yml -f docker-compose.prod.yml --profile web ps
```

Ручной деплой на сервере:

```bash
cd /opt/logbook
git pull --ff-only
./deploy/scripts/deploy-prod.sh          # по diff ORIG_HEAD..HEAD
./deploy/scripts/deploy-prod.sh ALL      # полный ребилд
./deploy/scripts/deploy-prod.sh web core-api
```

---

## 8. Какие сервисы пересобираются

| Изменения в git | Что деплоится |
|-----------------|---------------|
| `services/<name>/**` | только этот сервис |
| `apps/web/**` | `web` |
| `libs/common/**` | все Python-сервисы |
| `deploy/docker/**`, `docker-compose*.yml` | `ALL` |
| `deploy/rabbitmq/**` | redis/rabbitmq/postgres (recreate) |

---

## 9. Поведение при ошибках

| Этап | Результат на сервере |
|------|----------------------|
| CI красный | деплой **не** запускается |
| `git merge` не ff-only / dirty tree | деплой abort, стек как был |
| `docker compose build` упал | контейнеры **не** пересоздаются |
| `up` / health упал | откат образов `:predeploy` + recreate |

Это не blue-green на двух машинах: краткий разрыв возможен в момент `up --force-recreate`. Для нулевого downtime позже можно добавить registry + rolling update.

---

## 10. HTTPS (рекомендуется)

Проще всего — Caddy или Nginx на хосте как reverse proxy на `web:80`, либо отдельный контейнер.

Пример с Caddy на хосте:

```bash
apt-get install -y caddy
```

`/etc/caddy/Caddyfile`:

```text
your.domain.example {
    reverse_proxy 127.0.0.1:80
}
```

```bash
systemctl reload caddy
```

Тогда в `.env` выставьте `VK_*` и фронтовые URL на `https://your.domain.example`.

---

## 11. Чеклист перед первым автодеплоем

- [ ] Docker + Compose работают под `deploy`
- [ ] Репозиторий в `/opt/logbook`, ветка `main`/`master`
- [ ] `.env` с боевыми секретами, файл не в git
- [ ] `./deploy/scripts/deploy-prod.sh ALL` уже поднимал стек вручную
- [ ] SSH-ключ CI в `authorized_keys`, `docker ps` по SSH ок
- [ ] Environment `production` + secrets в GitHub
- [ ] Firewall: 22/80/443
- [ ] (Опционально) HTTPS и домен

Локально без сервера: `make ci` (lint/test/web). На сервере: `make deploy-prod` / скрипты выше.
