import { BUSINESS_REQUEST_ENDPOINT } from '@/lib/contact-config'

export interface BusinessRequestPayload {
  email: string
  phone: string
  message: string
  honeypot?: string
}

export class BusinessRequestError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'BusinessRequestError'
  }
}

async function parseJsonResponse(response: Response): Promise<{
  ok?: boolean
  message?: string
  detail?: string | Array<{ msg?: string }>
}> {
  try {
    return (await response.json()) as {
      ok?: boolean
      message?: string
      detail?: string | Array<{ msg?: string }>
    }
  } catch {
    return {}
  }
}

function extractErrorMessage(body: {
  message?: string
  detail?: string | Array<{ msg?: string }>
}): string | undefined {
  if (body.message) return body.message
  if (typeof body.detail === 'string') return body.detail
  if (Array.isArray(body.detail) && body.detail[0]?.msg) return body.detail[0].msg
  return undefined
}

/** Sends a business tariff request through the custom landing API. */
export async function submitBusinessRequest(payload: BusinessRequestPayload): Promise<void> {
  if (payload.honeypot?.trim()) {
    return
  }

  const response = await fetch(BUSINESS_REQUEST_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      email: payload.email || null,
      phone: payload.phone || null,
      message: payload.message,
      website: payload.honeypot ?? '',
    }),
  })

  const body = await parseJsonResponse(response)

  if (!response.ok) {
    throw new BusinessRequestError(extractErrorMessage(body) ?? 'submit_failed')
  }
}
