# Медиафайлы сайта

Статические файлы для лендинга и SEO-превью.

## Структура

```
public/media/
├── images/
│   ├── og-poster.jpg    — превью при отправке ссылки (og:image, обязателен JPG/PNG)
│   └── og-fallback.svg  — исходник постера (мессенджеры SVG не поддерживают)
└── videos/
    └── preview.mp4      — видео для Telegram/VK (og:video)
```

## Замена превью ссылки

1. Обновите `videos/preview.mp4` — inline-видео в Telegram/VK (og:video)
2. Перегенерируйте `images/og-poster.jpg` кадром из видео (og:image, обязателен JPG/PNG):
   `ffmpeg -ss 0.5 -i videos/preview.mp4 -vframes 1 -q:v 2 images/og-poster.jpg`
3. Пути и размеры задаются в `src/lib/media.ts` и дублируются в `index.html`
