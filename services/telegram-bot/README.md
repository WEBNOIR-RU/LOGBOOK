# services/telegram-bot

Воркер Telegram платформы LOGBOOK. Бизнес-трафик — **только через RabbitMQ**.

## Что делает сервис (сейчас)

- Живёт на сети `backend` (порты на хост не публикуются)
- Consumer очереди `telegram_bot.commands` (binding `telegram-bot.#`)
- Использует **default echo-handler**: любая action → событие `{action}.done`
- HTTP `/health` только внутри Docker-сети
- `TELEGRAM_BOT_TOKEN` в Compose задан, но **Bot API не интегрирован**

## Доступ снаружи

Нет. Команды только через брокер (обычно через gateway):

```bash
curl -s -X POST http://localhost:8080/api/v1/commands/telegram-bot \
  -H 'content-type: application/json' \
  -d '{"action":"ping","payload":{}}'
```

## Чего не хватает

- Реальный Telegram Bot API (long polling / webhook)
- Линковка Telegram-аккаунта с пользователем LOGBOOK
- Команды от `notifications` / `core-api` на отправку сообщений
- Обработка входящих апдейтов как команд/событий с сохранением в домене при необходимости

## Запуск

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build telegram-bot
```
