# services/notifications

Воркер доставки уведомлений платформы LOGBOOK. Бизнес-трафик — **только через RabbitMQ**.

## Что делает сервис

- Читает очередь `notifications.commands`
- `deliver` — inbox уже создан в `core-api`; дополнительно отправляет **email** (приглашения в папку / компанию)
- `send_otp` — письмо с кодом регистрации / смены email
- `ping` — health echo
- HTML-письма в стиле LOGBOOK (Cousine, монохром)
- HTTP `/health` только на `backend`

## Env

| Переменная | Назначение |
|------------|------------|
| `PUBLIC_APP_URL` | Базовый URL UI для кнопок «Принять» / «Отклонить» |
| `SMTP_HOST` | SMTP-сервер (пустой = email не отправляется) |
| `SMTP_PORT` | Обычно `465` (SSL) или `587` (STARTTLS) |
| `SMTP_USE_SSL` / `SMTP_USE_TLS` | Для 465: SSL=true, TLS=false |
| `MAIL_LOGIN_AUTH` / `MAIL_PASSWORD_AUTH` | Ящик OTP (регистрация) |
| `MAIL_LOGIN_NOTIFY` / `MAIL_PASSWORD_NOTIFY` | Ящик инвайтов / уведомлений |

Пароли со спецсимволами (в т.ч. начинающиеся с `=`) пишите в кавычках:
`MAIL_PASSWORD_AUTH="=secret"`.

Источник команд: outbox `core-api` после инвайтов / OTP.

```bash
curl -s -X POST http://localhost:8080/api/v1/commands/notifications \
  -H 'content-type: application/json' \
  -d '{"action":"deliver","payload":{"notification_id":1,"user_id":2,"kind":"folder_invite","email":"u@example.com","folder_id":3,"folder_title":"Demo","inviter_name":"Ann"}}'
```

## Запуск

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build notifications
```
