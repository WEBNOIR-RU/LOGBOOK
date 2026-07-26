import { LEGAL_CONTACT } from '@/content/legal/types'
import { FAQ_ITEMS } from '@/content/faq'
import { MEDIA } from '@/lib/media'
import { APP_BASE_URL } from '@/lib/app-urls'

export const SITE = {
  name: 'ЛОГБУК',
  nameLatin: 'LOGBOOK',
  tagline: 'база знаний встреч',
  title: 'ЛОГБУК — база знаний встреч: ИИ-протоколы и архив созвонов',
  description:
    'ЛОГБУК превращает записи встреч и голосовые в структурированную базу знаний: автоматическая транскрибация, ИИ-протоколы с решениями и умный поиск по всей истории созвонов.',
  keywords: [
    'база знаний встреч',
    'ИИ протоколы встреч',
    'архив созвонов',
    'транскрибация видео',
    'расшифровка аудио',
    'logbook ai',
    'логбук',
    'LOGBOOK',
  ].join(', '),
  url: LEGAL_CONTACT.siteUrl,
  appUrl: APP_BASE_URL,
  locale: 'ru_RU',
  language: 'ru',
  email: LEGAL_CONTACT.email,
  twitterHandle: '@logbook',
  themeColor: '#0066FF',
  ogImage: MEDIA.images.ogPoster,
  ogImageType: 'image/jpeg',
  ogImageWidth: 1200,
  ogImageHeight: 630,
  ogImageAlt: 'LOGBOOK — база знаний встреч и ИИ-протоколы',
  logo: '/icons/icon-192.png',
} as const

export interface PageSeo {
  title: string
  description: string
  ogTitle?: string
  ogDescription?: string
  path?: string
  noindex?: boolean
  type?: 'website' | 'article'
}

export const HOME_OG = {
  title: 'ЛОГБУК — база знаний встреч: ИИ-протоколы и архив созвонов',
  description:
    'Записи созвонов → готовые протоколы с решениями → единый архив с ИИ-поиском. Для менеджеров, тимлидов и команд.',
} as const

export const HOME_SEO: PageSeo = {
  title: SITE.title,
  description: SITE.description,
  ogTitle: HOME_OG.title,
  ogDescription: HOME_OG.description,
  path: '/',
  type: 'website',
}

/** SEO для разделов PWA на app.log-book.tech — подключить в клиентском приложении. */
export const APP_PAGE_SEO = {
  workspace: {
    title: 'База знаний | ЛОГБУК',
    description:
      'Личные и командные папки с протоколами, расшифровками встреч и умным ИИ-архивом.',
    path: '/',
  },
  ai: {
    title: 'LOGBOOK AI — Умный поиск по базе знаний встреч',
    description:
      'Задавайте вопросы к архиву созвонов, документам и папкам. ИИ найдет решения, задачи и контекст любых встреч.',
    path: '/ai',
  },
  company: {
    title: 'База знаний компании | ЛОГБУК',
    description:
      'Единый корпоративный архив встреч. Доступ к решениям, протоколам и проектам команды в одном месте.',
    path: '/company',
  },
  calendar: {
    title: 'Календарь встреч | ЛОГБУК',
    description: 'Связка расписания созвонов с базой знаний и готовыми протоколами.',
    path: '/calendar',
  },
} as const satisfies Record<string, PageSeo>

export const LEGAL_SEO: Record<string, PageSeo> = {
  '/privacy': {
    title: 'Политика конфиденциальности — ЛОГБУК',
    description:
      'Политика конфиденциальности и обработки персональных данных сервиса «ЛОГБУК».',
    path: '/privacy',
    type: 'article',
  },
  '/terms': {
    title: 'Пользовательское соглашение — ЛОГБУК',
    description: 'Условия использования платформы «ЛОГБУК» для пользователей сервиса.',
    path: '/terms',
    type: 'article',
  },
  '/personal-data': {
    title: 'Согласие на обработку персональных данных — ЛОГБУК',
    description: 'Согласие пользователя на обработку персональных данных в сервисе «ЛОГБУК».',
    path: '/personal-data',
    type: 'article',
  },
  '/cookies': {
    title: 'Политика cookie — ЛОГБУК',
    description: 'Информация об использовании файлов cookie на сайте log-book.tech.',
    path: '/cookies',
    type: 'article',
  },
}

function absoluteUrl(path = '/'): string {
  const normalized = path.startsWith('/') ? path : `/${path}`
  return `${SITE.url}${normalized === '/' ? '' : normalized}`
}

function upsertMeta(name: string, content: string, attribute: 'name' | 'property' = 'name') {
  if (!content) return

  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attribute}="${name}"]`)
  if (!el) {
    el = document.createElement('meta')
    el.setAttribute(attribute, name)
    document.head.appendChild(el)
  }
  el.content = content
}

function upsertLink(rel: string, href: string) {
  if (!href) return

  let el = document.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`)
  if (!el) {
    el = document.createElement('link')
    el.rel = rel
    document.head.appendChild(el)
  }
  el.href = href
}

function removeMeta(name: string, attribute: 'name' | 'property' = 'name') {
  document.head.querySelectorAll(`meta[${attribute}="${name}"]`).forEach((node) => node.remove())
}

function removeShareVideoMeta() {
  ;[
    'og:video',
    'og:video:secure_url',
    'og:video:type',
    'og:video:width',
    'og:video:height',
    'og:video:duration',
  ].forEach((name) => removeMeta(name, 'property'))
}

function clearDynamicJsonLd() {
  document.head.querySelectorAll('script[data-seo-jsonld]').forEach((node) => node.remove())
}

function upsertJsonLd(id: string, data: Record<string, unknown>) {
  let el = document.head.querySelector<HTMLScriptElement>(`script[data-seo-jsonld="${id}"]`)
  if (!el) {
    el = document.createElement('script')
    el.type = 'application/ld+json'
    el.setAttribute('data-seo-jsonld', id)
    document.head.appendChild(el)
  }
  el.textContent = JSON.stringify(data)
}

export function applyPageSeo(seo: PageSeo) {
  const path = seo.path ?? '/'
  const canonical = absoluteUrl(path)
  const ogImage = absoluteUrl(SITE.ogImage)
  const ogTitle = seo.ogTitle ?? seo.title
  const ogDescription = seo.ogDescription ?? seo.description
  const robots = seo.noindex
    ? 'noindex, nofollow'
    : 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1'

  document.documentElement.lang = SITE.language
  document.title = seo.title

  upsertMeta('description', seo.description)
  upsertMeta('keywords', SITE.keywords)
  upsertMeta('author', SITE.name)
  upsertMeta('robots', robots)
  upsertMeta('googlebot', robots)
  upsertMeta('theme-color', SITE.themeColor)
  upsertMeta('color-scheme', 'light')
  upsertMeta('format-detection', 'telephone=no')

  upsertLink('canonical', canonical)

  upsertMeta('og:title', ogTitle, 'property')
  upsertMeta('og:description', ogDescription, 'property')
  upsertMeta('og:url', canonical, 'property')
  upsertMeta('og:type', seo.type ?? 'website', 'property')
  upsertMeta('og:site_name', SITE.name, 'property')
  upsertMeta('og:locale', SITE.locale, 'property')
  upsertMeta('og:image', ogImage, 'property')
  upsertMeta('og:image:secure_url', ogImage, 'property')
  upsertMeta('og:image:type', SITE.ogImageType, 'property')
  upsertMeta('og:image:width', String(SITE.ogImageWidth), 'property')
  upsertMeta('og:image:height', String(SITE.ogImageHeight), 'property')
  upsertMeta('og:image:alt', SITE.ogImageAlt, 'property')

  removeShareVideoMeta()

  upsertMeta('twitter:card', 'summary_large_image')
  upsertMeta('twitter:title', ogTitle)
  upsertMeta('twitter:description', ogDescription)
  upsertMeta('twitter:image', ogImage)
  upsertMeta('twitter:image:alt', SITE.ogImageAlt)

  if (path === '/') {
    clearDynamicJsonLd()

    upsertJsonLd('organization', {
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: SITE.name,
      alternateName: [SITE.nameLatin, 'LogBook', 'логбук'],
      url: SITE.url,
      email: SITE.email,
      logo: {
        '@type': 'ImageObject',
        url: absoluteUrl(SITE.logo),
        width: 192,
        height: 192,
      },
      image: ogImage,
      description: SITE.description,
    })

    upsertJsonLd('website', {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: SITE.name,
      alternateName: [SITE.nameLatin, 'LogBook'],
      url: SITE.url,
      inLanguage: SITE.language,
      description: SITE.description,
      publisher: {
        '@type': 'Organization',
        name: SITE.name,
        logo: {
          '@type': 'ImageObject',
          url: absoluteUrl(SITE.logo),
        },
      },
    })

    upsertJsonLd('software', {
      '@context': 'https://schema.org',
      '@type': 'SoftwareApplication',
      name: SITE.name,
      alternateName: SITE.nameLatin,
      applicationCategory: 'BusinessApplication',
      operatingSystem: 'Web',
      url: SITE.appUrl,
      description: SITE.description,
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'RUB',
        description: 'Бесплатный тариф Free — 180 минут аудио',
      },
    })

    upsertJsonLd('faq', {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: FAQ_ITEMS.map((item) => ({
        '@type': 'Question',
        name: item.question,
        acceptedAnswer: {
          '@type': 'Answer',
          text: item.answer,
        },
      })),
    })
  } else {
    clearDynamicJsonLd()

    upsertJsonLd('webpage', {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: seo.title,
      description: seo.description,
      url: canonical,
      inLanguage: SITE.language,
      isPartOf: {
        '@type': 'WebSite',
        name: SITE.name,
        url: SITE.url,
      },
    })
  }
}

export function getSeoForPath(path: string): PageSeo {
  return LEGAL_SEO[path] ?? HOME_SEO
}
