# services/telegram-bot

Telegram-бот для загрузки голосовых сообщений, аудио и видео в [LogBook](https://app.log-book.tech).

## Возможности

- 🎤 Приём голосовых, аудиофайлов и видео
- 📤 Автоматическая загрузка в LogBook API через api-gateway
- 📬 Доставка готовых транскриптов и отчётов (RabbitMQ events + fallback-поллинг)
- 🔑 Мульти-пользовательская авторизация через `/login`
- 🌐 Поддержка русского и английского языков
- 📂 Просмотр документов
- 🖥️ Работа через прокси (для регионов с блокировкой Telegram)
- 📊 Health-check эндпоинт `/health`

## Архитектура

```
Telegram User
    │
    ▼
telegram-bot (python-telegram-bot polling)
    │
    ├── HTTP ──► api-gateway ──► core-api (login, upload, get document)
    │
    └── AMQP ◄── platform.events (transcribe.done, generate_report.done)
```

Бот — это FastAPI-приложение, которое в lifespan запускает три подсистемы:
1. **Telegram polling** — asyncio.Task, принимает сообщения от пользователей
2. **RabbitMQ command consumer** — слушает `telegram_bot.commands` (ping, send_message)
3. **RabbitMQ events consumer** — слушает `platform.events` для мгновенного уведомления о готовности документов

Сессии пользователей хранятся в Redis (`lb:tg:user:{chat_id}`).

## Переменные окружения

| Переменная | Назначение | По умолчанию |
|-----------|-----------|-------------|
| `TELEGRAM_BOT_TOKEN` | Токен бота от @BotFather | *обязательно* |
| `TELEGRAM_PROXY` | SOCKS5/HTTP прокси для Telegram API | не задан |
| `LOGBOOK_API_URL` | URL api-gateway | `http://api-gateway:8000` |
| `LOGBOOK_WEB_URL` | Публичный URL для ссылок | `https://app.log-book.tech` |

## Запуск (dev)

```bash
# В корне репозитория
docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build telegram-bot
```

## Запуск локально

```bash
cp .env.example .env  # если ещё нет
# Заполнить TELEGRAM_BOT_TOKEN

cd services/telegram-bot
uv sync --all-extras --all-groups
uv run uvicorn main:app --host 0.0.0.0 --port 8000 --app-dir src --reload
```

Проверить:
```bash
curl http://localhost:8000/health
```
