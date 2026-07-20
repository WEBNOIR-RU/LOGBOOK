# База данных «Товарищ» (log-book) — схема и описание для миграции

**Снимок:** 2026-07-20 17:49 UTC  
**СУБД:** PostgreSQL 16  
**БД:** `tovarishch`  
**Alembic head:** `20260721_0024`  
**ORM:** SQLAlchemy 2 / FastAPI

## Файлы бэкапа (эта же папка)

| Файл | Назначение |
|------|------------|
| `tovarishch_20260720_174953.dump` | Полный бэкап в формате `pg_dump -Fc` (рекомендуется для restore) |
| `tovarishch_20260720_174953_full.sql` | Полный plain SQL (schema + data) |
| `tovarishch_20260720_174953_schema.sql` | Только DDL |
| `tovarishch_20260720_174953_data.sql` | Только данные (`INSERT`) |

### Восстановление

```bash
# custom format
pg_restore -U <user> -d <dbname> --clean --if-exists tovarishch_20260720_174953.dump

# или plain SQL
psql -U <user> -d <dbname> -f tovarishch_20260720_174953_full.sql
```

В Docker:

```bash
docker compose exec -T db pg_restore -U tovarishch -d tovarishch --clean --if-exists < tovarishch_20260720_174953.dump
```

> В дампе есть PII, хеши паролей, refresh-токены и JWT denylist. Не коммитьте в публичный репозиторий.

---

## Назначение продукта (домен)

Приложение для **транскрибации аудиозаписей встреч** и **генерации отчётов/протоколов через LLM**.

Типичный поток:

1. Пользователь регистрируется / логинится (JWT + refresh-сессии).
2. Создаётся **компания** и **workspace** (рабочее пространство).
3. Внутри workspace — **папки** и **документы** (встречи).
4. К документу загружается аудио → **document_assets** (файл на диске / object storage).
5. ASR пишет результат в **transcriptions** (1:1 к документу).
6. LLM генерирует **reports** по шаблону из **report_types** (1:1 к документу).
7. Чат по документу/папке хранится в **chat_messages**; квоты — через **plans** / **plan_limits** и **chat_usage_events**.

---

## Объём данных на момент бэкапа

| Таблица | Строк |
|--------|------:|
| users | 10 |
| companies | 10 |
| workspaces | 10 |
| workspace_members | (см. дамп) |
| folders | 21 |
| documents | 117 |
| document_assets | 101 |
| transcriptions | 99 |
| reports | 117 |
| report_types | 4 |
| plans | 5 |
| plan_limits | 20 |
| roles | 3 |
| user_sessions | 166 |
| chat_messages | 246 |
| chat_usage_events | (см. дамп) |
| registration_* / revoked_access_jtis | служебные |

---

## ER-диаграмма (логические связи)

```mermaid
erDiagram
    plans ||--o{ plan_limits : has
    plans ||--o{ users : "user.plan_id"
    plans ||--o{ companies : "company.plan_id"
    roles ||--o{ company_members : role
    roles ||--o{ workspace_members : role
    users ||--o{ user_sessions : has
    users ||--o{ companies : owns
    users ||--o{ company_members : member
    users ||--o{ workspaces : owns
    users ||--o{ workspace_members : member
    users ||--o{ documents : creates
    companies ||--o{ company_settings : settings
    companies ||--o{ company_members : members
    companies ||--o{ workspaces : has
    companies ||--o{ report_types : "optional custom"
    workspaces ||--o{ workspace_members : members
    workspaces ||--o{ folders : has
    folders ||--o{ folder_members : members
    users ||--o{ folder_members : member
    users ||--o{ folders : owns
    roles ||--o{ folder_members : role
    workspaces ||--o{ documents : has
    workspaces ||--o{ calendar_events : has
    workspaces ||--o{ chat_messages : has
    workspaces ||--o{ chat_usage_events : has
    users ||--o{ calendar_events : creates
    folders ||--o{ documents : contains
    report_types ||--o{ documents : "preferred type"
    report_types ||--o{ reports : snapshot
    documents ||--o{ document_assets : assets
    documents ||--|| transcriptions : "1:1"
    documents ||--|| reports : "1:1"
    document_assets ||--o| transcriptions : "optional asset"
```

---

## Иерархия сущностей

```
User
 └─ Company (owner_id → User, plan_id → Plan)
     ├─ CompanyMember / CompanySetting
     ├─ ReportType (company_id NULL = глобальный шаблон)
     └─ Workspace (company_id, owner_id)
         ├─ WorkspaceMember
         ├─ Folder (owner_id)
         │   └─ FolderMember[]
         ├─ CalendarEvent (scope: personal | company)
         └─ Document
             ├─ DocumentAsset[]
             ├─ Transcription (unique document_id)
             └─ Report (unique document_id)
```

---

## Статусы (строковые, без PG ENUM)

Хранятся как `varchar`, валидируются в коде.

### `documents.status`

| Значение | Смысл |
|----------|--------|
| `draft` | Черновик |
| `uploaded` | Аудио загружено |
| `processing` | Идёт ASR/обработка |
| `ready` | Готов (транскрипт/отчёт доступны) |

Soft-delete: `documents.deleted_at` (`timestamp`, nullable). В ORM-модели на диске поле могло отставать — **в живой БД колонка есть**.

### `transcriptions.status`

| Значение |
|----------|
| `pending` |
| `processing` |
| `succeeded` |
| `failed` |

### `reports.status`

| Значение |
|----------|
| `pending` |
| `processing` |
| `ready` |
| `failed` |

### `users.status`

Обычно `active` (строка, не enum).

### Chat

- `chat_messages.role`: `user` / `assistant` (и аналоги)
- `chat_messages.scope_type` + `scope_id`: скоуп треда (`document` / `folder` + id сущности)

---

## Справочники (seed)

### `roles`

| id | title |
|----|--------|
| 1 | owner |
| 2 | member |
| 3 | admin |

### `plans`

| id | slug | title | active | price_rub_month |
|----|------|-------|--------|-----------------|
| 1 | free | Free | yes | 0 |
| 2 | start | Старт | yes | (см. данные) |
| 3 | profi | Профи | yes | |
| 4 | business | Бизнес | yes | |
| 5 | owner | Владелец | **no** | служебный высокий лимит |

### `plan_limits` (ключи квот)

| limit_key | смысл |
|-----------|--------|
| `max_audio_hours_month` | часы аудио / месяц |
| `max_chat_requests_month` | запросы чата / месяц |
| `max_documents_per_folder` | документов в папке |
| `max_meetings_month` | встреч / месяц |

Значения на момент бэкапа: free(2/5/3/2), start(10/30/5/10), profi(30/90/10/30), business(100/300/20/100), owner(10000/100000/1000/100000).

### `report_types` (глобальные, `company_id IS NULL`)

| slug | title |
|------|--------|
| `full_protocol` | Полный протокол встречи |
| `short_summary` | Краткое резюме |
| `technical_protocol` | Технический протокол |
| `improvement` | Улучшение записи |

Поля шаблона: `system_prompt` (text), `template_options` (jsonb), `selected_sections` у report — выбор секций пользователем.

---

## Таблицы подробно

Типы ниже — как в PostgreSQL. PK везде `integer` identity/serial, кроме composite PK и JTI-таблиц.

### Служебные / auth

#### `alembic_version`

| Колонка | Тип | Nullable | Описание |
|---------|-----|----------|----------|
| version_num | varchar(32) PK | NO | Текущая ревизия миграций |

#### `users`

| Колонка | Тип | Nullable | Default | Описание |
|---------|-----|----------|---------|----------|
| id | serial PK | NO | | |
| email | varchar UNIQUE | NO | | Логин |
| name | varchar | YES | | |
| surname | varchar | YES | | |
| status | varchar(64) | NO | | жизненный статус аккаунта |
| password_hash | varchar | NO | | хеш пароля |
| avatar_url | varchar | NO | `''` | |
| is_active | boolean | NO | | |
| plan_id | int FK→plans RESTRICT | NO | 1 | тариф пользователя |
| marketing_opt_in | boolean | NO | | |
| terms_accepted_at | timestamptz | YES | | |

#### `user_sessions`

| Колонка | Тип | Nullable | Описание |
|---------|-----|----------|----------|
| id | serial PK | NO | |
| user_id | int FK→users CASCADE | NO | |
| refresh_token | varchar UNIQUE | NO | |
| device_info | varchar | YES | |
| ip_address | varchar | YES | |
| is_active | boolean | YES | |
| created_at | timestamp | NO | |
| last_active | timestamp | NO | |

#### `registration_challenges`

Email OTP при регистрации: `email` UNIQUE, `code_hash`, `expires_at`, `verify_attempts`, `marketing_opt_in`, timestamps tz.

#### `registration_consumed_jtis`

| Колонка | Тип | Описание |
|---------|-----|----------|
| jti | varchar(64) PK | использованный registration JWT id |
| consumed_at | timestamptz | |

#### `revoked_access_jtis`

| Колонка | Тип | Описание |
|---------|-----|----------|
| jti | varchar(64) PK | отозванный access JWT |
| expires_at | timestamptz | |
| revoked_at | timestamptz | |

---

### Биллинг / роли

#### `plans` / `plan_limits`

См. seed выше. `plan_limits`: UNIQUE `(plan_id, limit_key)`.

#### `roles`

Справочник ролей для membership.

---

### Организации

#### `companies`

| Колонка | Тип | FK | on delete |
|---------|-----|-----|-----------|
| id | serial PK | | |
| name | varchar(255) | | |
| owner_id | int | users | RESTRICT |
| subscription_end_at | timestamp | | |
| logo_url | varchar(1024) | | |
| description | text | | |
| plan_id | int | plans | RESTRICT |

#### `company_members`

UNIQUE `(company_id, user_id)`. FK: company CASCADE, user CASCADE, role RESTRICT. `joined_at`.

#### `company_settings`

KV: `(company_id, setting_key, setting_value)`.

---

### Workspace

#### `workspaces`

UNIQUE `(company_id, slug)`.

| Колонка | FK | on delete |
|---------|-----|-----------|
| owner_id | users | RESTRICT |
| company_id | companies | CASCADE |
| title, slug, created_at, updated_at | | |

#### `workspace_members`

Composite PK `(workspace_id, user_id)`. `role_id` → roles RESTRICT.

#### `folders`

| Колонка | Описание |
|---------|----------|
| workspace_id | FK CASCADE |
| owner_id | FK → users RESTRICT |
| title | |
| color_key | default `blue` |
| sort_order | default 0 |
| created_at | |

Папка **общая** (`visibility=shared`), если в `folder_members` есть хотя бы один участник с ролью не `owner`.

#### `folder_members`

Composite PK `(folder_id, user_id)`.

| Колонка | FK / notes |
|---------|------------|
| folder_id | folders CASCADE |
| user_id | users CASCADE |
| role_id | roles RESTRICT (`1=owner`, `2=member`) |
| joined_at | timestamptz |

---

#### `calendar_events`

Запланированные события личного (`scope=personal`) и корпоративного (`scope=company`) календаря. Протоколы/файлы на календарь **не** линкуются FK — UI показывает документы по `documents.created_at`.

| Колонка | Тип | FK / notes |
|---------|-----|------------|
| id | serial PK | |
| workspace_id | int | workspaces CASCADE |
| creator_id | int | users SET NULL |
| scope | varchar(16) | `personal` \| `company` (CHECK) |
| title | varchar(512) | |
| description | text | nullable |
| starts_at / ends_at | timestamptz | CHECK `ends_at >= starts_at` |
| status | varchar(64) | default `Запланировано` |
| created_at / updated_at | timestamptz | |

Indexes: `(workspace_id, scope, starts_at)`, `(workspace_id, starts_at)`.

---

### Уведомления и приглашения

#### `invites`

Pending-приглашения в папку или компанию. Доступ (`folder_members` / `company_members`) создаётся только после `accepted`.

| Колонка | Тип | FK / notes |
|---------|-----|------------|
| id | serial PK | |
| kind | varchar(16) | `folder` \| `company` |
| folder_id | int | folders CASCADE, null если company |
| company_id | int | companies CASCADE, null если folder |
| inviter_id / invitee_id | int | users CASCADE |
| status | varchar(16) | `pending` \| `accepted` \| `declined` \| `cancelled` |
| created_at / responded_at | timestamptz | |

CHECK: ровно один target. Partial UNIQUE: один `pending` на `(folder_id, invitee)` и на `(company_id, invitee)`.

#### `notifications`

In-app inbox. Строка пишется в той же транзакции, что и invite; worker `notifications.deliver` — best-effort (email later).

| Колонка | Тип | FK / notes |
|---------|-----|------------|
| id | serial PK | |
| user_id | int | users CASCADE (получатель) |
| kind | varchar(32) | `folder_invite` \| `company_invite` \| `system` \| … |
| title / body | | |
| invite_id | int | invites SET NULL |
| payload | jsonb | folder_id, company_id, inviter_name, … |
| is_read | bool | default false |
| created_at / read_at | timestamptz | |

Indexes: `(user_id, created_at DESC)`, `(user_id, is_read)`.

---

### Контент встречи

#### `documents`

| Колонка | Тип | FK / notes |
|---------|-----|------------|
| id | serial PK | |
| creator_id | int | users SET NULL |
| workspace_id | int | workspaces CASCADE |
| folder_id | int | folders SET NULL |
| report_type_id | int | report_types SET NULL |
| title | varchar(512) | |
| raw_audio_url | varchar(2048) | legacy/URL ссылка на аудио |
| status | varchar(64) | default `draft` |
| created_at / updated_at | timestamp | |
| deleted_at | timestamp | soft delete |

Индекс: `(workspace_id, folder_id)`, `deleted_at`.

#### `document_assets`

Метаданные файла (байты лежат вне БД по `storage_key`).

| Колонка | Описание |
|---------|----------|
| document_id | FK CASCADE |
| storage_key | UNIQUE путь/ключ в storage |
| original_filename | |
| content_type | MIME |
| size_bytes | bigint |
| sha256 | optional |
| created_at | |

#### `transcriptions`

**1 документ → 1 транскрипт** (`UNIQUE document_id`).

| Колонка | Описание |
|---------|----------|
| document_id | FK CASCADE, unique |
| asset_id | FK document_assets SET NULL |
| text | полный текст ASR |
| language | varchar(8) |
| asr_elapsed | float секунды ASR |
| asr_chunks | int |
| duration_seconds | длительность аудио |
| status / error_message | |
| created_at / completed_at | |

#### `report_types`

Шаблоны отчётов. `company_id NULL` = глобальный; иначе кастом компании (CASCADE с company). UNIQUE `slug`.

#### `reports`

**1 документ → 1 отчёт** (`UNIQUE document_id`).

| Колонка | Тип | Описание |
|---------|-----|----------|
| document_id | int unique | FK CASCADE |
| report_type_id | int | snapshot типа, SET NULL |
| status | varchar(32) | |
| selected_sections | jsonb | default `[]` — какие секции выбраны |
| sections | jsonb | default `{}` — структурированный результат |
| content_markdown | text | итоговый markdown |
| error_message | text | |
| created_at / updated_at | timestamp | |

---

### Чат

#### `chat_messages`

| Колонка | Описание |
|---------|----------|
| workspace_id | FK CASCADE |
| scope_type | например `document` / `folder` |
| scope_id | id сущности в скоупе |
| role | `user` / `assistant` |
| content | text |
| created_at | индекс по `(workspace_id, scope_type, scope_id, created_at)` |

#### `chat_usage_events`

Учёт расхода чат-квоты: `user_id`, `workspace_id`, `scope_type`, `scope_id` (nullable), `created_at`.

---

## Foreign keys (полный список)

| From | Column | To | ON DELETE |
|------|--------|-----|-----------|
| users | plan_id | plans.id | RESTRICT |
| user_sessions | user_id | users.id | CASCADE |
| plan_limits | plan_id | plans.id | CASCADE |
| companies | owner_id | users.id | RESTRICT |
| companies | plan_id | plans.id | RESTRICT |
| company_settings | company_id | companies.id | CASCADE |
| company_members | company_id | companies.id | CASCADE |
| company_members | user_id | users.id | CASCADE |
| company_members | role_id | roles.id | RESTRICT |
| workspaces | company_id | companies.id | CASCADE |
| workspaces | owner_id | users.id | RESTRICT |
| workspace_members | workspace_id | workspaces.id | CASCADE |
| workspace_members | user_id | users.id | CASCADE |
| workspace_members | role_id | roles.id | RESTRICT |
| folders | workspace_id | workspaces.id | CASCADE |
| folders | owner_id | users.id | RESTRICT |
| folder_members | folder_id | folders.id | CASCADE |
| folder_members | user_id | users.id | CASCADE |
| folder_members | role_id | roles.id | RESTRICT |
| calendar_events | workspace_id | workspaces.id | CASCADE |
| calendar_events | creator_id | users.id | SET NULL |
| documents | creator_id | users.id | SET NULL |
| documents | workspace_id | workspaces.id | CASCADE |
| documents | folder_id | folders.id | SET NULL |
| documents | report_type_id | report_types.id | SET NULL |
| report_types | company_id | companies.id | CASCADE |
| document_assets | document_id | documents.id | CASCADE |
| transcriptions | document_id | documents.id | CASCADE |
| transcriptions | asset_id | document_assets.id | SET NULL |
| reports | document_id | documents.id | CASCADE |
| reports | report_type_id | report_types.id | SET NULL |
| chat_messages | workspace_id | workspaces.id | CASCADE |
| chat_usage_events | user_id | users.id | CASCADE |
| chat_usage_events | workspace_id | workspaces.id | CASCADE |

---

## Что важно учесть при миграции в другое приложение

1. **Иерархия обязательна:** User → Company → Workspace → Document. Один пользователь в текущей модели обычно имеет одну компанию и один workspace (по данным продакшена).
2. **1:1 связи:** `transcriptions.document_id` и `reports.document_id` уникальны — не моделируйте как many.
3. **Файлы не в БД:** `document_assets.storage_key` указывает на файловое хранилище приложения; без копирования файлов аудио потеряется.
4. **Время:** большинство бизнес-таблиц — `timestamp without time zone` (naive UTC в коде). Auth/registration — часто `timestamptz`.
5. **JSON:** `reports.sections`, `reports.selected_sections`, `report_types.template_options` — jsonb/json; структура зависит от типа отчёта.
6. **Квоты:** лимиты на плане пользователя (`users.plan_id`) и/или компании (`companies.plan_id`) — уточните бизнес-правило в целевом приложении.
7. **Сессии/JWT denylist** (`user_sessions`, `revoked_access_jtis`, registration JTI) при миграции пользователей обычно **не переносят** — пользователи логинятся заново.
8. **Пароли:** `password_hash` — формат хеша текущего бэкенда; при смене алгоритма нужна reset-password кампания.
9. **Alembic:** если поднимаете клон 1-в-1, после restore версия уже `20260525_0014`; не гоняйте `upgrade` поверх без нужды.
10. **Soft delete документов:** фильтруйте `deleted_at IS NULL` в новом API.

---

## Рекомендуемый порядок загрузки данных (если не через pg_restore)

1. `plans` → `plan_limits` → `roles`  
2. `users`  
3. `companies` → `company_settings` → `company_members`  
4. `report_types`  
5. `workspaces` → `workspace_members` → `folders` → `calendar_events`  
6. `documents` → `document_assets` → `transcriptions` → `reports`  
7. `chat_messages` / `chat_usage_events`  
8. (опционально) sessions / JTI tables  

---

## Связанный код в репозитории

- ORM: `app/models/`
- Миграции: `alembic/versions/`
- Статусы: `app/core/document_status.py`, `transcription_status.py`, `report_status.py`
