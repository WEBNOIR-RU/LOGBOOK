/** SEO copy for ЛОГБУК — automatic meeting knowledge base. */

export const SITE_URL = "https://app.log-book.tech";
export const OG_IMAGE = `${SITE_URL}/og/og-image.jpg`;
export const OG_IMAGE_ALT =
  "ЛОГБУК — рабочая область с папками и протоколами встреч";

export interface SeoPage {
  title: string;
  description: string;
  keywords?: string;
  ogTitle?: string;
  ogDescription?: string;
  path: string;
  /** Private app screens stay out of the index. */
  robots?: string;
}

export const HOME_SEO: SeoPage = {
  title: "ЛОГБУК — Автоматическая база знаний встреч и AI-архив протоколов",
  description:
    "Превращайте записи встреч и голосовые в структурированную базу знаний. Автоматическая транскрибация, ИИ-протоколы решений и умный поиск по всей истории созвонов.",
  keywords:
    "база знаний встреч, ai архив созвонов, протоколы встреч ии, транскрибация видео, расшифровка аудио, logbook ai, ЛОГБУК, LOGBOOK",
  ogTitle: "ЛОГБУК — Живая база знаний ваших встреч и решений",
  ogDescription:
    "Записи созвонов → готовые протоколы → единый корпоративный и личный архив с ИИ-поиском. Ни одно решение не потеряется.",
  path: "/",
  robots: "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1",
};

export const APP_SEO = {
  areas: {
    title: "База знаний | ЛОГБУК",
    description:
      "Личные и командные папки с протоколами, расшифровками встреч и умным ИИ-архивом.",
    path: "/",
    robots: "noindex, nofollow",
  },
  ai: {
    title: "LOGBOOK AI — Умный поиск по базе знаний встреч",
    description:
      "Задавайте вопросы к архиву созвонов, документам и папкам. ИИ найдет решения, задачи и контекст любых встреч.",
    path: "/",
    robots: "noindex, nofollow",
  },
  company: {
    title: "База знаний компании | ЛОГБУК",
    description:
      "Единый корпоративный архив встреч. Доступ к решениям, протоколам и проектам команды в одном месте.",
    path: "/company",
    robots: "noindex, nofollow",
  },
  calendar: {
    title: "Календарь встреч | ЛОГБУК",
    description:
      "Связка расписания созвонов с базой знаний и готовыми протоколами.",
    path: "/calendar",
    robots: "noindex, nofollow",
  },
  history: {
    title: "История | ЛОГБУК",
    description: "История действий в базе знаний встреч ЛОГБУК.",
    path: "/history",
    robots: "noindex, nofollow",
  },
  support: {
    title: "Поддержка | ЛОГБУК",
    description: "Помощь и ответы по базе знаний встреч ЛОГБУК.",
    path: "/support",
    robots: "noindex, nofollow",
  },
  profile: {
    title: "Профиль | ЛОГБУК",
    description: "Настройки аккаунта и тарифов ЛОГБУК.",
    path: "/profile",
    robots: "noindex, nofollow",
  },
} as const satisfies Record<string, SeoPage>;

export const AUTH_SEO = {
  login: {
    title: "Вход | ЛОГБУК — База знаний встреч",
    description:
      "Войдите в ЛОГБУК, чтобы открыть личную и командную базу знаний встреч, протоколы и LOGBOOK AI.",
    path: "/login",
    robots: "noindex, follow",
  },
  register: {
    title: "Регистрация | ЛОГБУК — База знаний встреч",
    description:
      "Создайте аккаунт ЛОГБУК и начните собирать автоматическую базу знаний из записей встреч и созвонов.",
    path: "/register",
    robots: "noindex, follow",
  },
} as const satisfies Record<string, SeoPage>;

/** Telegram BotFather display name and About text. */
export const TELEGRAM_BOT_SEO = {
  name: "ЛОГБУК | AI База знаний встреч",
  about:
    "Присылайте сюда голосовые или аудио созвонов. Я расшифрую запись, сгенерирую протокол и добавлю его в вашу базу знаний ЛОГБУК.",
  shortDescription:
    "Голосовые и аудио созвонов → расшифровка, ИИ-протокол и база знаний ЛОГБУК.",
} as const;

export type AppSeoOptions = {
  /** True when document/folder AI chat panel is the active context. */
  aiChat?: boolean;
};

export function resolveSeo(pathname: string, options: AppSeoOptions = {}): SeoPage {
  if (pathname === "/" || pathname === "") {
    return HOME_SEO;
  }
  if (pathname.startsWith("/login")) return AUTH_SEO.login;
  if (pathname.startsWith("/register")) return AUTH_SEO.register;
  if (pathname.startsWith("/legal")) {
    return {
      title: "Юридическая информация | ЛОГБУК",
      description: "Условия использования и политика конфиденциальности ЛОГБУК.",
      path: pathname,
      robots: "index, follow",
    };
  }
  if (pathname.startsWith("/company")) return APP_SEO.company;
  if (pathname.startsWith("/calendar")) return APP_SEO.calendar;
  if (pathname.startsWith("/history")) return APP_SEO.history;
  if (pathname.startsWith("/support")) return APP_SEO.support;
  if (pathname.startsWith("/profile")) return APP_SEO.profile;
  if (pathname.startsWith("/folder") || pathname.startsWith("/doc")) {
    return options.aiChat ? APP_SEO.ai : APP_SEO.areas;
  }
  if (options.aiChat) return APP_SEO.ai;
  return APP_SEO.areas;
}

export function resolveAppSeo(
  pathname: string,
  options: AppSeoOptions = {},
): SeoPage {
  if (pathname.startsWith("/company")) {
    return options.aiChat ? APP_SEO.ai : APP_SEO.company;
  }
  if (pathname.startsWith("/calendar")) return APP_SEO.calendar;
  if (pathname.startsWith("/history")) return APP_SEO.history;
  if (pathname.startsWith("/support")) return APP_SEO.support;
  if (pathname.startsWith("/profile")) return APP_SEO.profile;
  if (options.aiChat) return APP_SEO.ai;
  return APP_SEO.areas;
}
