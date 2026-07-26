import workspaceDashboard from '@/assets/images/workspace-dashboard.png'

/** Пути к статическим медиафайлам в `public/media/` и импортам Vite */
export const MEDIA = {
  images: {
    /** Постер для превью ссылки (Telegram, VK, WhatsApp и др.) — только JPG/PNG */
    ogPoster: '/media/images/og-poster.jpg',
    businessPeople: '/media/images/business-people.jpg',
    personalIdeas: '/media/images/20943650.jpg',
    bookLaptop: '/media/images/book-laptop.jpg',
    groupPeople: '/media/images/group-people.jpg',
    /** Скрин рабочей области — через import, чтобы не блокировался как /image.png */
    appDashboard: workspaceDashboard,
  },  videos: {
    /** Превью при отправке ссылки на главную (Telegram, VK и др.) */
    sharePreview: '/media/videos/preview.mp4',
  },
} as const

export const SHARE_PREVIEW_VIDEO = {
  path: MEDIA.videos.sharePreview,
  type: 'video/mp4',
  width: 1920,
  height: 1080,
  duration: 9,
} as const
