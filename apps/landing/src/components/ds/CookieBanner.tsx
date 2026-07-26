import { useEffect, useState } from 'react'
import { Cookie } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { AppLink } from '@/lib/router'
import { cn } from '@/lib/utils'
import {
  ensureAnalyticsFromConsent,
  initYandexMetrika,
  readCookieConsent,
  writeCookieConsent,
  type CookieConsentValue,
} from '@/lib/yandex-metrika'

export function CookieBanner() {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const consent = readCookieConsent()
    if (consent === 'accepted') {
      ensureAnalyticsFromConsent()
      return
    }
    if (consent === 'necessary') return
    setVisible(true)
  }, [])

  const choose = (value: CookieConsentValue) => {
    writeCookieConsent(value)
    if (value === 'accepted') {
      initYandexMetrika()
    }
    setVisible(false)
  }

  if (!visible) return null

  return (
    <div
      role="dialog"
      aria-labelledby="cookie-title"
      aria-describedby="cookie-desc"
      className={cn('fixed bottom-0 inset-x-0 z-[200] p-4 sm:p-5 cookie-slide-up')}
    >
      <div className="container-ds max-w-none sm:max-w-[var(--container-max)] mx-auto">
        <div className="clay-card-section bg-surface-white p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-4 shadow-[0_-4px_32px_rgba(0,0,0,0.08)] border border-black/8">
          <div className="flex gap-3 flex-1 min-w-0">
            <div className="shrink-0 w-10 h-10 rounded-full bg-surface-clay flex items-center justify-center">
              <Cookie className="w-5 h-5 text-text-accent" strokeWidth={1.5} />
            </div>
            <div className="min-w-0">
              <p id="cookie-title" className="text-h3 font-semibold mb-1">
                Мы используем cookie
              </p>
              <p id="cookie-desc" className="text-small text-text-muted leading-relaxed">
                Необходимые cookie нужны для работы сайта. Аналитические (Яндекс Метрика,
                включая карту кликов и Вебвизор) включаются только с вашего согласия. Подробнее
                в{' '}
                <AppLink to="/cookies" className="text-text-accent underline underline-offset-2">
                  политике cookie
                </AppLink>{' '}
                и{' '}
                <AppLink to="/privacy" className="text-text-accent underline underline-offset-2">
                  конфиденциальности
                </AppLink>
                .
              </p>
            </div>
          </div>
          <div className="flex flex-col xs:flex-row gap-2 sm:shrink-0 w-full sm:w-auto">
            <Button
              variant="primary"
              onClick={() => choose('accepted')}
              className="w-full sm:w-auto justify-center"
            >
              Принять все
            </Button>
            <Button
              variant="outline"
              onClick={() => choose('necessary')}
              className="w-full sm:w-auto justify-center !text-small"
            >
              Только необходимые
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
