import { LEGAL_CONTACT } from '@/content/legal/types'

/** Inbox for business tariff requests */
export const BUSINESS_INBOX = LEGAL_CONTACT.email

/** Custom contact API on the same domain */
export const BUSINESS_REQUEST_ENDPOINT =
  (import.meta.env.VITE_BUSINESS_REQUEST_ENDPOINT as string | undefined) ?? '/api/business-request'
