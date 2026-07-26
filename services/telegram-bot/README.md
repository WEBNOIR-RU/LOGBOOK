# services/telegram-bot

Telegram-бот для загрузки голосовых сообщений, аудио и видео в [ЛОГБУК](https://app.log-book.tech) — автоматическую базу знаний встреч.

## BotFather (имя и описание)

При старте сервис синхронизирует профиль через Bot API. Эталон для ручной настройки:

| Поле | Текст |
|------|--------|
| **Имя** | `ЛОГБУК \| AI База знаний встреч` |
| **About** | Присылайте сюда голосовые или аудио созвонов. Я расшифрую запись, сгенерирую протокол и добавлю его в вашу базу знаний ЛОГБУК. |
| **Short description** | Голосовые и аудио созвонов → расшифровка, ИИ-протокол и база знаний ЛОГБУК. |

## Возможности

- 🎤 Приём голосовых, аудиофайлов и видео
- 📤 Автоматическая загрузка в LogBook API через api-gateway
- 📬 Доставка готовых транскриптов и отчётов (RabbitMQ events + fallback-поллинг)
- 🔗 Работа только с Telegram, **привязанным в приложении** (без `/login`)
- 🌐 Поддержка русского и английского языков
- 📂 Просмотр документов
- 🖥️ Работа через прокси (для регионов с блокировкой Telegram)
- 📊 Health-check эндпоинт `/health`

## Привязка аккаунта

1. В веб-приложении: **Профиль → Привязанные аккаунты → Telegram → Привязать**
2. Открывается deep-link `t.me/<bot>?start=<token>`
3. Бот подтверждает токен через `POST /api/v1/auth/telegram/confirm`
4. Дальнейшие сообщения проверяют привязку через `POST /api/v1/auth/telegram/session` и лимиты API при загрузке

## Архитектура

```
Telegram User
    │
    ▼
telegram-bot (python-telegram-bot polling)
    │
    ├── HTTP ──► api-gateway ──► core-api (link/session, upload, get document)
    │
    └── AMQP ◄── platform.events (transcribe.done, generate_report.done)
```

Сессии кеша хранятся в Redis (`lb:tg:user:{chat_id}`). Источник истины — `user_identities` (`provider=telegram`).

## Переменные окружения

| Переменная | Назначение | По умолчанию |
|-----------|-----------|-------------|
| `TELEGRAM_BOT_TOKEN` | Токен бота от @BotFather | *обязательно* |
| `TELEGRAM_BOT_USERNAME` | Username бота без `@` | *обязательно для привязки* |
| `TELEGRAM_BOT_INTERNAL_SECRET` | Общий секрет с core-api | *обязательно* |
| `TELEGRAM_PROXY` | SOCKS5/HTTP прокси для Telegram API | не задан |
| `PUBLIC_APP_URL` | Публичный URL приложения | `https://app.log-book.tech` |

## Запуск (dev)

```bash
# В корне репозитория
docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build telegram-bot
```

## Запуск локально

```bash
cp .env.example .env  # если ещё нет
# Заполнить TELEGRAM_BOT_TOKEN, TELEGRAM_BOT_USERNAME, TELEGRAM_BOT_INTERNAL_SECRET

cd services/telegram-bot
uv sync --all-extras --all-groups
uv run uvicorn main:app --host 0.0.0.0 --port 8000 --app-dir src --reload
```

Проверить:
```bash
curl http://localhost:8000/health
```
