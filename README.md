# ЛОГБУК — Neural Archive

Фронтенд-платформа для управления документами и областями знаний.

## Стек

- React 19 + TypeScript
- Vite
- Tailwind CSS v4
- Мок-данные (без бэкенда)

## Запуск

```bash
npm install
npm run dev
```

Откройте [http://localhost:5173](http://localhost:5173).

## Структура

```
src/
  components/
    areas/       — карточки папок и документов
    layout/      — sidebar, header, right panel
    views/       — экраны навигации
    widgets/     — календарь, хранилище, промо
    ui/          — базовые UI-элементы
  data/mock.ts   — мок-данные
  types/         — TypeScript-типы
```

## Дизайн

Система **Pristine Intelligence** — см. `DESIGN.md` и референс `code.html`.
