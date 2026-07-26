export type LegalBlock =
  | { type: 'p'; text: string }
  | { type: 'ul'; items: string[] }
  | { type: 'ol'; items: string[] }
  | { type: 'table'; headers: string[]; rows: string[][] }

export interface LegalDocument {
  slug: string
  title: string
  updatedAt: string
  intro?: string
  sections: Array<{
    id: string
    title: string
    blocks: LegalBlock[]
  }>
  requisites?: string[]
}

/** Контакты и домен Сервиса «Логбук» */
export const LEGAL_CONTACT = {
  email: 'info@log-book.tech',
  support: 'info@log-book.tech',
  site: 'log-book.tech',
  siteUrl: 'https://log-book.tech',
} as const

/**
 * Поля для подстановки — отображаются красным на юридических страницах.
 * Замените [[...]] на свои данные в файлах src/content/legal/*.ts
 */
export const PH = {
  company: '[[Укажите наименование организации]]',
  ogrn: '[[Укажите ОГРН]]',
  inn: '[[Укажите ИНН]]',
  kpp: '[[Укажите КПП]]',
  address: '[[Укажите юридический адрес]]',
  analytics: 'Яндекс Метрика (ООО «ЯНДЕКС», счётчик 111047224)',
  cloudProvider: '[[Укажите облачного провайдера]]',
  paymentProvider: '[[Укажите платёжного провайдера]]',
} as const

/** Шаблон для текстов документов (оператор + контакты) */
export const LEGAL_OPERATOR = {
  ...LEGAL_CONTACT,
  company: PH.company,
  ogrn: PH.ogrn,
  inn: PH.inn,
  kpp: PH.kpp,
  address: PH.address,
} as const
