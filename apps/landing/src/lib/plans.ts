import { APP_URLS } from '@/lib/app-urls'
import type { PricingPlan } from '@/components/ds/PricingCard'

const PLANS_ENDPOINT =
  (import.meta.env.VITE_PLANS_ENDPOINT as string | undefined) ?? '/api/plans'

const UNLIMITED = 100_000

export interface PublicPlanLimit {
  limit_key: string
  limit_value: number
}

export interface PublicPlan {
  id: number
  slug: string
  title: string
  price_rub_month: number
  description: string
  sort_order: number
  badge: string | null
  features: string[]
  limits: PublicPlanLimit[]
}

/** Fallback when core-api / landing-contact is unreachable. */
export const FALLBACK_PLANS: PublicPlan[] = [
  {
    id: 1,
    slug: 'free',
    title: 'Free',
    price_rub_month: 0,
    description: 'Демо-тариф: знакомство с сервисом и виральный охват.',
    sort_order: 10,
    badge: null,
    features: [
      'Базовая транскрибация',
      'Стандартное AI-резюме и список задач',
      'Экспорт TXT / PDF',
    ],
    limits: [
      { limit_key: 'max_audio_hours_month', limit_value: 3 },
      { limit_key: 'max_documents_per_folder', limit_value: 3 },
      { limit_key: 'max_chat_requests_month', limit_value: 30 },
      { limit_key: 'max_folder_chat_requests_month', limit_value: 10 },
    ],
  },
  {
    id: 2,
    slug: 'start',
    title: 'Старт',
    price_rub_month: 990,
    description: 'Персональный тариф для фрилансеров и менеджеров проектов.',
    sort_order: 20,
    badge: null,
    features: [
      'Всё из Free',
      'Кастомные шаблоны саммари',
      'Экспорт в Telegram и Google Docs',
      'Поиск по тексту встреч',
    ],
    limits: [
      { limit_key: 'max_audio_hours_month', limit_value: 25 },
      { limit_key: 'max_documents_per_folder', limit_value: 5 },
      { limit_key: 'max_chat_requests_month', limit_value: 200 },
      { limit_key: 'max_folder_chat_requests_month', limit_value: 50 },
    ],
  },
  {
    id: 3,
    slug: 'profi',
    title: 'Профи',
    price_rub_month: 1990,
    description: 'Командный тариф: общий workspace и расширенная AI-аналитика.',
    sort_order: 30,
    badge: 'best_seller',
    features: [
      'Всё из Старт',
      'Командный workspace',
      'Кастомные AI-промпты по встрече',
      'Анализ долей речи спикеров',
      'Бессрочное хранение',
    ],
    limits: [
      { limit_key: 'max_audio_hours_month', limit_value: UNLIMITED },
      { limit_key: 'max_documents_per_folder', limit_value: UNLIMITED },
      { limit_key: 'max_chat_requests_month', limit_value: UNLIMITED },
      { limit_key: 'max_folder_chat_requests_month', limit_value: UNLIMITED },
    ],
  },
  {
    id: 4,
    slug: 'business',
    title: 'Бизнес',
    price_rub_month: 3990,
    description: 'Корпоративный тариф с повышенными лимитами и приоритетной поддержкой.',
    sort_order: 40,
    badge: null,
    features: [
      'Всё из Профи',
      'Оплата по счёту для юрлиц',
      'Приоритетная поддержка',
      'Расширенные интеграции (скоро)',
    ],
    limits: [],
  },
]

function limitValue(plan: PublicPlan, key: string): number | undefined {
  return plan.limits.find((item) => item.limit_key === key)?.limit_value
}

function formatHours(value: number | undefined): string | null {
  if (value == null) return null
  if (value >= UNLIMITED) return 'Безлимит часов аудио в месяц'
  const minutes = value * 60
  if (Number.isInteger(minutes)) {
    return `${minutes.toLocaleString('ru-RU')} минут аудио в месяц`
  }
  return `${value} ч аудио в месяц`
}

function formatDocs(value: number | undefined): string | null {
  if (value == null) return null
  if (value >= UNLIMITED) return 'Безлимитное количество протоколов в папке'
  return `До ${value} протоколов в папке`
}

function formatChat(value: number | undefined, scope: 'встрече' | 'папке'): string | null {
  if (value == null) return null
  if (value >= UNLIMITED) return `Безлимит вопросов по ${scope}`
  return `${value} вопросов по ${scope}`
}

/** Build feature bullets: marketing features first, then key limits. */
export function buildFeatureList(plan: PublicPlan): string[] {
  const fromCatalog = plan.features.filter(Boolean)
  const extras = [
    formatHours(limitValue(plan, 'max_audio_hours_month')),
    formatDocs(limitValue(plan, 'max_documents_per_folder')),
    formatChat(limitValue(plan, 'max_chat_requests_month'), 'встрече'),
    formatChat(limitValue(plan, 'max_folder_chat_requests_month'), 'папке'),
  ].filter((item): item is string => Boolean(item))

  const merged = [...fromCatalog]
  for (const extra of extras) {
    if (!merged.some((item) => item.toLowerCase() === extra.toLowerCase())) {
      merged.push(extra)
    }
  }
  return merged
}

export function formatPrice(priceRubMonth: number): { price: string; period?: string } {
  if (priceRubMonth <= 0) {
    return { price: '0 ₽' }
  }
  return {
    price: `${priceRubMonth.toLocaleString('ru-RU')} ₽`,
    period: '/ месяц',
  }
}

function badgeLabel(badge: string | null, slug: string): string | undefined {
  if (!badge) {
    return slug === 'start' || slug === 'profi' ? undefined : undefined
  }
  if (badge === 'best_seller') return 'Популярный'
  return badge
}

export function toPricingPlan(plan: PublicPlan): PricingPlan {
  const isBusiness = plan.slug === 'business'
  const { price, period } = isBusiness
    ? { price: 'По запросу', period: undefined }
    : formatPrice(plan.price_rub_month)
  const highlighted = plan.badge === 'best_seller' && !isBusiness

  return {
    id: plan.slug,
    name: plan.title,
    price,
    period,
    description: plan.description,
    features: buildFeatureList(plan),
    cta: isBusiness
      ? 'Оставить заявку'
      : plan.price_rub_month <= 0
        ? 'Начать бесплатно'
        : 'Выбрать тариф',
    href: isBusiness ? '#business-request' : APP_URLS.register,
    highlighted,
    badge: badgeLabel(plan.badge, plan.slug),
  }
}

export async function fetchPublicPlans(): Promise<PublicPlan[]> {
  try {
    const response = await fetch(PLANS_ENDPOINT, {
      headers: { Accept: 'application/json' },
    })
    if (!response.ok) {
      throw new Error(`plans_http_${response.status}`)
    }
    const body = (await response.json()) as { items?: PublicPlan[] }
    if (!Array.isArray(body.items) || body.items.length === 0) {
      throw new Error('plans_empty')
    }
    return body.items
  } catch {
    return FALLBACK_PLANS
  }
}
