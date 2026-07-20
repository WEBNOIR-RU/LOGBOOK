# VK ID OAuth 2.1 — настройка приложения и `.env`

OAuth через [VK ID](https://id.vk.com) (протокол OAuth 2.1 + PKCE). В LOGBOOK обмен кода на токены выполняется на бэкенде (`core-api`); фронт только открывает authorize URL и меняет одноразовый `ticket` на JWT.

Документация VK:

- [Реализация OAuth 2.1](https://id.vk.ru/about/business/go/docs/ru/vkid/latest/vk-id/connection/realization)
- [Справочник API](https://id.vk.com/about/business/go/docs/ru/vkid/latest/vk-id/connection/api-description)
- [Кабинет приложений](https://id.vk.com)

## 1. Создать приложение в кабинете VK ID

1. Откройте [https://id.vk.com](https://id.vk.com) и войдите под аккаунтом разработчика.
2. Раздел **«Мои приложения»** → **«Создать приложение»**.
3. Укажите название (например `LOGBOOK`), платформу **Web / сайт**.
4. После создания откройте карточку приложения и скопируйте:
   - **ID приложения** → `VK_CLIENT_ID`
   - **Защищённый ключ** (если есть) → `VK_CLIENT_SECRET`  
     Для public-клиента с PKCE секрет можно оставить пустым; PKCE обязателен в любом случае.

## 2. Доверенный Redirect URI

В настройках приложения добавьте **ровно** тот URL, который будет в `VK_REDIRECT_URI` (символ в символ).

**Локальная разработка (через api-gateway):**

```text
http://localhost:8080/api/v1/auth/vk/callback
```

Порт берётся из `GATEWAY_PORT` в `.env` (по умолчанию `8080`). Если порт другой — подставьте его.

**Прод:**

```text
https://<ваш-домен-api>/api/v1/auth/vk/callback
```

Несколько URI можно добавить списком (dev + prod).

## 3. Права доступа (scope)

Включите в кабинете доступы, которые запросит сервис:

- `vkid.personal_info` — имя, фамилия, фото (базовый набор)
- `email` — почта для связки/логина

В коде по умолчанию: `VK_SCOPE=email vkid.personal_info`.

## 4. Заполнить `.env`

Скопируйте из [`.env.example`](../../.env.example) и заполните:

```bash
# VK ID (OAuth 2.1 + PKCE)
VK_CLIENT_ID=          # ID приложения из кабинета
VK_CLIENT_SECRET=      # защищённый ключ; можно пусто для public + PKCE
VK_REDIRECT_URI=http://localhost:8080/api/v1/auth/vk/callback
VK_FRONTEND_COMPLETE_URL=http://localhost:5173/auth/vk/complete
VK_SCOPE=email vkid.personal_info
```

`VK_FRONTEND_COMPLETE_URL` — куда бэкенд редиректит после успешного callback (страница обмена ticket на JWT).

Для prod:

```bash
VK_REDIRECT_URI=https://<api-домен>/api/v1/auth/vk/callback
VK_FRONTEND_COMPLETE_URL=https://<web-домен>/auth/vk/complete
```

Переменные пробрасываются в контейнер `core-api` через `docker-compose.yml`.

## 5. Миграция и перезапуск

```bash
# применить схему (user_identities, oauth_states, oauth_login_tickets)
docker compose exec core-api uv run alembic upgrade head

# перезапуск, чтобы подтянуть env и код
docker compose up -d --build core-api api-gateway web
```

Либо из каталога сервиса (если БД доступна с хоста):

```bash
cd services/core-api
uv run alembic upgrade head
```

> **Порт gateway:** в `.env` смотрите `GATEWAY_PORT` (часто `8000` или `8080`) и подставьте его в `VK_REDIRECT_URI` и в кабинете VK.
## 6. Проверка

1. Откройте `/login` → кнопка **VK** → должен открыться экран VK ID.
2. После согласия — возврат на `/auth/vk/complete` → вход в приложение.
3. Регистрация: `/register` → **VK** — тот же OAuth; новый пользователь создаётся при первом входе.
4. Профиль → **Привязанные аккаунты** → Привязать / Отвязать VK.

### Поток API

| Шаг | Метод | Путь |
|-----|--------|------|
| Старт | `POST` | `/api/v1/auth/vk/start` `{ "mode": "login"\|"register"\|"link" }` → `{ authorize_url }` |
| Callback | `GET` | `/api/v1/auth/vk/callback?code&state&device_id` → redirect на frontend с `ticket` |
| Обмен | `POST` | `/api/v1/auth/vk/exchange` `{ "ticket" }` → JWT `TokenPair` |
| Список | `GET` | `/api/v1/me/identities` |
| Отвязка | `DELETE` | `/api/v1/me/identities/vk` |

Для `mode=link` нужен Bearer access token текущего пользователя.

Отвязка VK запрещена, если у пользователя нет пароля и нет других привязок (иначе нельзя войти снова).

## Частые ошибки

| Симптом | Причина |
|---------|---------|
| `redirect_uri mismatch` | URI в кабинете ≠ `VK_REDIRECT_URI` |
| `invalid_client` | Неверный `VK_CLIENT_ID` / secret |
| Callback 404 | Gateway/core-api не запущены или неверный порт |
| `VK ID не настроен` (503) | Пустой `VK_CLIENT_ID` в env контейнера |
| Вечный stub-toast на кнопке VK | Фронт не обновлён / старый бандл |

## Что не входит в этот этап

- Яндекс / Telegram / MAX OAuth
- VK ID Web SDK One Tap (используется чистый redirect)
- Долгое хранение VK access/refresh токенов на нашей стороне
