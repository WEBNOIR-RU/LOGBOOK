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

> Пароля у `deploy` нет (`--disabled-password`).  
> `sudo` от имени `deploy` **не сработает** (и не нужен): Docker — через группу `docker`, файлы проекта — через `chown deploy`.

На **своей машине** сгенерируйте ключ только для CI (без passphrase — GitHub Secrets так проще):

```bash
ssh-keygen -t ed25519 -f logbook-deploy -C "github-actions-logbook" -N ""
```

- `logbook-deploy` — **приватный** → GitHub secret `DEPLOY_SSH_KEY`
- `logbook-deploy.pub` — **публичный** → на сервер в `authorized_keys`

На сервере:

```bash
# вставьте содержимое logbook-deploy.pub (одна строка ssh-ed25519 ...)
nano /home/deploy/.ssh/authorized_keys
chown -R deploy:deploy /home/deploy/.ssh
chmod 600 /home/deploy/.ssh/authorized_keys
```

Проверка с локальной машины:

```bash
ssh -i logbook-deploy deploy@YOUR_SERVER_IP 'docker ps'
```

Рекомендуется запретить парольный SSH и root-login в **серверном** конфиге  
(`/etc/ssh/sshd_config` или `/etc/ssh/sshd_config.d/99-hardening.conf`), **не** в `/etc/ssh/ssh_config` (это клиент):

```text
PasswordAuthentication no
PermitRootLogin no
```

затем `sshd -t && systemctl reload ssh`.

**Важно:** пока GitHub Actions ходит как `DEPLOY_USER=root`, не ставьте `PermitRootLogin no`. Сначала убедитесь, что вход `deploy@…` по ключу работает.

---

## 3.1. Шпаргалка: как зайти и что делать под `deploy`

### Канонический путь проекта

| | Путь |
|--|------|
| Код + `.env` + compose | **`/opt/logbook`** |
| Домашняя папка `deploy` | `/home/deploy` (`~`) — **не** сюда клонировать прод |

Не держите второй клон в `~/LOGBOOK` — правки `.env` от root в одном месте не попадут в другое, и вы будете «менять файл впустую».

### Как зайти в `deploy`

**С ПК (MobaXterm / терминал)** — отдельная SSH-сессия:

```bash
ssh deploy@YOUR_SERVER_IP
# или с ключом CI:
ssh -i logbook-deploy deploy@YOUR_SERVER_IP
```

**Уже сидите как root** на сервере:

```bash
su - deploy
# промпт станет: deploy@hostname:~$
cd /opt/logbook
pwd   # должно быть /opt/logbook
```

`su - deploy` открывает **login-shell** в домашней папке — всегда после этого делайте `cd /opt/logbook`.

Не вставляйте пачкой `su - deploy` + следующие команды в одном буфере: часть команд может уйти «не туда». Пишите по одной строке после появления промпта `deploy@…`.

### Типичный день под `deploy`

```bash
cd /opt/logbook

# статус
docker compose -f docker-compose.yml -f docker-compose.prod.yml --profile web ps
git status
git log -1 --oneline

# логи
docker compose -f docker-compose.yml -f docker-compose.prod.yml --profile web logs -f --tail=100

# ручной деплой после git pull
git pull --ff-only
./deploy/scripts/deploy-prod.sh ALL
# или только web:
./deploy/scripts/deploy-prod.sh web
```

### `.env` — только один файл

```bash
cd /opt/logbook
cp -n .env.example .env   # если ещё нет
nano .env                 # или правка в MobaXterm SFTP
```

После правок от **root** через SFTP обязательно:

```bash
# от root
chown deploy:deploy /opt/logbook/.env
chmod 600 /opt/logbook/.env
```

Значения с пробелами и «опасными» символами — **в двойных кавычках**:

```env
VK_SCOPE="email vkid.personal_info"
# пароль, начинающийся с '='
MAIL_PASSWORD_AUTH="=your-actual-password"
# символ $ в пароле — удваивать для Docker Compose (иначе `$mbE` станет пустой подстановкой)
MAIL_PASSWORD_NOTIFY="xx$$mbEyy"
```

Compose предупреждение `The "mbE" variable is not set` = в `.env` есть `$mbE` без экранирования.  
Не делайте `source .env` в bash — Compose читает `.env` сам.
Смена портов (`PROD_WEB_PORT` и т.п.) применяется только после **пересоздания** контейнера:

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml --profile web \
  up -d --force-recreate web
```

Проверка порта:

```bash
grep PROD_WEB_PORT /opt/logbook/.env
docker compose -f docker-compose.yml -f docker-compose.prod.yml ps
# в PORTS должно быть: 127.0.0.1:8088->80/tcp
```

Docker `web` слушает только loopback. Снаружи — хостовый nginx/caddy на 80/443 → `127.0.0.1:8088` ([deploy/nginx/host-edge.conf.example](../../deploy/nginx/host-edge.conf.example)).

### Что делать от root, а что от deploy

| Задача | Кто |
|--------|-----|
| `apt`, `ufw`, `sshd`, системный nginx/caddy | **root** |
| `mkdir /opt/logbook` + `chown deploy` | **root** |
| `git clone/pull`, `.env`, `docker compose`, deploy-скрипты | **deploy** |
| GitHub Actions SSH | пользователь из `DEPLOY_USER` (лучше `deploy`) |

### Отдельный ключ: сервер → GitHub (clone/pull)

Ключ `logbook-deploy` с ПК — для **Actions → сервер**.  
Для **сервер → GitHub** (private repo) нужен Deploy key:

```bash
# под deploy
ssh-keygen -t ed25519 -f ~/.ssh/id_ed25519 -C "logbook-server-git" -N ""
cat ~/.ssh/id_ed25519.pub
```

Публичный ключ → GitHub → repo → Settings → **Deploy keys** → Add (read-only достаточно).

```bash
ssh -T git@github.com
cd /opt/logbook
git pull --ff-only
```

---

## 4. Firewall

```bash
ufw default deny incoming
ufw default allow outgoing
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
# не открывайте 8088 (Docker web) и 8000 (gateway) наружу — только loopback / Docker network
ufw enable
ufw status
```

В prod UI (`web`) проксирует `/api/` на `api-gateway` внутри Docker-сети — снаружи достаточно **80/443** на хосте.

---

## 5. Клон репозитория и первый запуск

Клонируйте **сразу в `/opt/logbook`**, не в `~/LOGBOOK` (см. [§ 3.1](#31-шпаргалка-как-зайти-и-что-делать-под-deploy)).

```bash
# от root — один раз создать каталог
mkdir -p /opt/logbook
chown deploy:deploy /opt/logbook

# переключиться в deploy
su - deploy
cd /opt/logbook
pwd   # /opt/logbook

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
| `PUBLIC_APP_URL` | URL фронта для кнопок в письмах (`https://…`) |
| `MAIL_LOGIN_AUTH` / `MAIL_PASSWORD_AUTH` | ящик OTP |
| `MAIL_LOGIN_NOTIFY` / `MAIL_PASSWORD_NOTIFY` | ящик уведомлений |
| `SMTP_HOST` / `SMTP_PORT` (часто 465) | SMTP-сервер |
| `VK_*` | OAuth, если используете |
| `ENVIRONMENT` | `production` |
| `PROD_WEB_PORT` | loopback-порт Docker web (`8088`); хост-nginx → сюда |
| `VK_REDIRECT_URI` / `VK_FRONTEND_COMPLETE_URL` | публичные URL вашего домена |

Первый подъём стека:

```bash
chmod +x deploy/scripts/*.sh
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
# или
./deploy/scripts/deploy-prod.sh ALL

curl -sS "http://127.0.0.1:${PROD_WEB_PORT:-8088}/health"
curl -sS "http://127.0.0.1:${PROD_WEB_PORT:-8088}/api/v1/status"
docker compose -f docker-compose.yml -f docker-compose.prod.yml ps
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

## 10. HTTPS — одна точка входа (хостовый nginx)

Схема: **интернет → хост :443 → `127.0.0.1:8088` (Docker `web`)**.  
`api-gateway` с хоста не публикуется; UI ходит в API через `/api/` внутри контейнера `web`.

Готовый конфиг: [`deploy/nginx/host-edge.conf.example`](../../deploy/nginx/host-edge.conf.example).

```bash
# в /opt/logbook/.env
PROD_WEB_PORT=8088
PUBLIC_APP_URL=https://your.domain.example
VK_REDIRECT_URI=https://your.domain.example/api/v1/auth/vk/callback
VK_FRONTEND_COMPLETE_URL=https://your.domain.example/auth/vk/complete

docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --force-recreate web

# как root
cp /opt/logbook/deploy/nginx/host-edge.conf.example /etc/nginx/sites-available/logbook
# замените your.domain.example
ln -sf /etc/nginx/sites-available/logbook /etc/nginx/sites-enabled/
nginx -t && systemctl reload nginx
certbot --nginx -d your.domain.example

ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
# не открывайте 8088/8000 наружу
```

Альтернатива — Caddy:

```text
your.domain.example {
    reverse_proxy 127.0.0.1:8088
}
```

---

## 11. Чеклист перед первым автодеплоем

- [ ] Работаете из `/opt/logbook` под `deploy` (не из `~/LOGBOOK`)
- [ ] Docker + Compose работают под `deploy`
- [ ] Репозиторий в `/opt/logbook`, ветка `main`/`master`
- [ ] `.env` с боевыми секретами, владелец `deploy`, файл не в git
- [ ] `./deploy/scripts/deploy-prod.sh ALL` уже поднимал стек вручную
- [ ] SSH-ключ CI в `authorized_keys`, `docker ps` по SSH ок
- [ ] Environment `production` + secrets в GitHub
- [ ] Firewall: 22 + 80/443 (не открывать 8088/8000 наружу)
- [ ] (Опционально) HTTPS: `deploy/nginx/host-edge.conf.example` + certbot

Шпаргалка по пользователю: [§ 3.1](#31-шпаргалка-как-зайти-и-что-делать-под-deploy).

Локально без сервера: `make ci` (lint/test/web). На сервере: `make deploy-prod` / скрипты выше.
