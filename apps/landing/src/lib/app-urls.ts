/** Базовый URL приложения «Логбук». */
export const APP_BASE_URL = 'https://app.log-book.tech'

/** Ссылки на страницы приложения с лендинга. */
export const APP_URLS = {
  login: `${APP_BASE_URL}/login`,
  register: `${APP_BASE_URL}/register`,
  workspace: `${APP_BASE_URL}/`,
  ai: `${APP_BASE_URL}/ai`,
  company: `${APP_BASE_URL}/company`,
  calendar: `${APP_BASE_URL}/calendar`,
} as const
