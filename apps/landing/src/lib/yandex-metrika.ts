/** Yandex.Metrika — loads only after analytics cookie consent (152-FZ). */

export const YANDEX_METRIKA_ID = 111047224

/** Bump when consent semantics change so the banner is shown again. */
export const COOKIE_CONSENT_KEY = 'logbook-cookie-consent.v2'

export type CookieConsentValue = 'accepted' | 'necessary'

type YmStub = ((...args: unknown[]) => void) & { a?: unknown[][]; l?: number }

declare global {
  interface Window {
    ym?: YmStub
    __ymInited?: boolean
    dataLayer?: unknown[]
  }
}

export function readCookieConsent(): CookieConsentValue | null {
  try {
    const value = localStorage.getItem(COOKIE_CONSENT_KEY)
    if (value === 'accepted' || value === 'necessary') return value
    return null
  } catch {
    return null
  }
}

export function writeCookieConsent(value: CookieConsentValue): void {
  try {
    localStorage.setItem(COOKIE_CONSENT_KEY, value)
  } catch {
    // Ignore quota / private mode errors.
  }
}

/**
 * Inject Metrika tag and init counter. Safe to call multiple times.
 * Call only after the user accepted analytical cookies.
 */
export function initYandexMetrika(): void {
  if (typeof window === 'undefined' || window.__ymInited) return
  window.__ymInited = true
  window.dataLayer = window.dataLayer || []

  const src = `https://mc.yandex.ru/metrika/tag.js?id=${YANDEX_METRIKA_ID}`

  ;(function (m: Window, e: Document, t: string, r: string, i: 'ym') {
    const stub: YmStub = function (...args: unknown[]) {
      ;(stub.a = stub.a || []).push(args)
    }
    m[i] = m[i] || stub
    m[i]!.l = Date.now()
    for (let j = 0; j < e.scripts.length; j++) {
      if (e.scripts[j]?.src === r) return
    }
    const k = e.createElement(t) as HTMLScriptElement
    const a = e.getElementsByTagName(t)[0]
    k.async = true
    k.src = r
    a?.parentNode?.insertBefore(k, a)
  })(window, document, 'script', src, 'ym')

  window.ym?.(YANDEX_METRIKA_ID, 'init', {
    ssr: true,
    webvisor: true,
    clickmap: true,
    ecommerce: 'dataLayer',
    referrer: document.referrer,
    url: location.href,
    accurateTrackBounce: true,
    trackLinks: true,
  })
}

/** Start Metrika if consent was previously granted. */
export function ensureAnalyticsFromConsent(): void {
  if (readCookieConsent() === 'accepted') {
    initYandexMetrika()
  }
}
