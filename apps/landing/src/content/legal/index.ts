import { cookiePolicy } from '@/content/legal/cookies'
import { personalDataConsent } from '@/content/legal/personal-data'
import { privacyPolicy } from '@/content/legal/privacy'
import { termsOfService } from '@/content/legal/terms'
import type { LegalDocument } from '@/content/legal/types'

export const LEGAL_ROUTES: Record<string, LegalDocument> = {
  '/privacy': privacyPolicy,
  '/terms': termsOfService,
  '/cookies': cookiePolicy,
  '/personal-data': personalDataConsent,
}

export function getLegalDocument(path: string): LegalDocument | undefined {
  return LEGAL_ROUTES[path]
}

export const LEGAL_PAGES = Object.entries(LEGAL_ROUTES).map(([path, doc]) => ({
  path,
  title: doc.title,
  slug: doc.slug,
}))
