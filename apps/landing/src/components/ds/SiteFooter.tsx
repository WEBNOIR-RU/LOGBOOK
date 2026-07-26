import { CTABlock } from '@/components/ds/CTABlock'
import { LegalText } from '@/components/legal/LegalText'
import { APP_URLS } from '@/lib/app-urls'
import { AppLink } from '@/lib/router'
import { LEGAL_CONTACT, PH } from '@/content/legal/types'

export function FooterCTA() {
  return (
    <section
      id="footer-cta"
      className="w-full bg-surface-accent py-14 md:py-20 text-inverse"
      aria-labelledby="footer-cta-heading"
    >
      <div className="container-ds">
        <CTABlock
          inverted
          title="ГОТОВЫ НАЧАТЬ?"
          description="Создайте базу знаний из ваших встреч: протоколы, решения и ИИ-поиск по архиву. 180 минут аудио на тарифе Free."
          buttonLabel="→ Запустить ЛОГБУК бесплатно"
          href={APP_URLS.register}
        />
      </div>
    </section>
  )
}

const LEGAL_LINKS = [
  { label: 'Политика конфиденциальности', href: '/privacy' },
  { label: 'Пользовательское соглашение', href: '/terms' },
  { label: 'Обработка персональных данных', href: '/personal-data' },
  { label: 'Cookie-файлы', href: '/cookies' },
]

const FOOTER_NAV = [
  { label: 'О продукте', href: '#solution' },
  { label: 'Сценарии', href: '#use-cases' },
  { label: 'Аудитория', href: '#audience' },
  { label: 'Тарифы', href: '#pricing' },
  { label: 'FAQ', href: '#faq' },
  { label: 'Контакты', href: `mailto:${LEGAL_CONTACT.email}` },
]

export function SiteFooter() {
  return (
    <footer className="w-full bg-surface-dark text-text-inverse border-t border-white/10">
      <div className="container-ds py-12 md:py-14">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10 md:gap-8">
          <div className="lg:col-span-1">
            <p className="text-xl font-medium tracking-tight mb-3">логбук</p>
            <p className="text-small text-white/60 leading-relaxed max-w-xs">
              Автоматическая база знаний встреч: протоколы, решения и ИИ-поиск по архиву созвонов.
            </p>
          </div>

          <div>
            <p className="text-small font-semibold uppercase tracking-wide text-white/80 mb-4">
              Навигация
            </p>
            <ul className="space-y-2.5">
              {FOOTER_NAV.map((item) => (
                <li key={item.href}>
                  <a
                    href={item.href}
                    className="text-small text-white/55 no-underline hover:text-white transition-colors"
                  >
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <p className="text-small font-semibold uppercase tracking-wide text-white/80 mb-4">
              Документы
            </p>
            <ul className="space-y-2.5">
              {LEGAL_LINKS.map((item) => (
                <li key={item.href}>
                  <AppLink
                    to={item.href}
                    className="text-small text-white/55 no-underline hover:text-white transition-colors"
                  >
                    {item.label}
                  </AppLink>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <p className="text-small font-semibold uppercase tracking-wide text-white/80 mb-4">
              Контакты
            </p>
            <ul className="space-y-2.5 text-small text-white/55">
              <li>
                <a
                  href={`mailto:${LEGAL_CONTACT.email}`}
                  className="no-underline hover:text-white transition-colors"
                >
                  {LEGAL_CONTACT.email}
                </a>
              </li>
              <li className="pt-1 text-white/40">
                <LegalText text={PH.address} />
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-white/10 flex flex-col sm:flex-row justify-between items-center gap-3 text-small text-white/40">
          <p>© {new Date().getFullYear()} Логбук. Все права защищены.</p>
          <p>
            ИНН <LegalText text={PH.inn} /> · ОГРН <LegalText text={PH.ogrn} />
          </p>
        </div>
      </div>
    </footer>
  )
}
