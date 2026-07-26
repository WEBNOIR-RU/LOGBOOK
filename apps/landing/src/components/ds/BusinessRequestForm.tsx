import { useState, type FormEvent } from 'react'

import { Button } from '@/components/ui/button'
import { BusinessRequestError, submitBusinessRequest } from '@/lib/business-request'
import { BUSINESS_INBOX } from '@/lib/contact-config'
import { cn } from '@/lib/utils'

type FormStatus = 'idle' | 'submitting' | 'success' | 'error'

interface BusinessRequestFormProps {
  className?: string
}

/** `ym-disable-keys` — do not record keystrokes in Yandex Metrika Webvisor. */
const INPUT_CLASS =
  'ym-disable-keys w-full rounded-[14px] border border-black/10 bg-surface-white px-4 py-3 text-small text-text-primary placeholder:text-text-muted outline-none transition-[border-color,box-shadow] focus:border-text-accent/40 focus:shadow-[0_0_0_3px_rgba(0,102,255,0.12)]'

const LABEL_CLASS = 'block text-small font-medium text-text-primary mb-1.5'

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())
}

function isValidPhone(value: string): boolean {
  const trimmed = value.trim()
  return /^[\d\s+()-]{7,}$/.test(trimmed) && /\d/.test(trimmed)
}

export function BusinessRequestForm({ className }: BusinessRequestFormProps) {
  const [status, setStatus] = useState<FormStatus>('idle')
  const [errorMessage, setErrorMessage] = useState('')

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setErrorMessage('')

    const form = event.currentTarget
    const data = new FormData(form)
    const email = String(data.get('email') ?? '').trim()
    const phone = String(data.get('phone') ?? '').trim()
    const message = String(data.get('message') ?? '').trim()
    const honeypot = String(data.get('_honey') ?? '').trim()

    if (!email && !phone) {
      setErrorMessage('Укажите email или номер телефона.')
      return
    }

    if (email && !isValidEmail(email)) {
      setErrorMessage('Проверьте формат email.')
      return
    }

    if (phone && !isValidPhone(phone)) {
      setErrorMessage('Проверьте формат номера телефона.')
      return
    }

    if (!message) {
      setErrorMessage('Напишите коротко, чем можем помочь.')
      return
    }

    setStatus('submitting')

    try {
      await submitBusinessRequest({ email, phone, message, honeypot })
      form.reset()
      setStatus('success')
    } catch (error) {
      setStatus('error')
      if (error instanceof BusinessRequestError && error.message !== 'submit_failed') {
        setErrorMessage(error.message)
      } else {
        setErrorMessage(
          `Не удалось отправить заявку. Напишите нам на ${BUSINESS_INBOX} — мы ответим вручную.`,
        )
      }
    }
  }

  return (
    <div
      id="business-request"
      className={cn(
        'rounded-card border border-black/6 bg-surface-white p-5 md:p-6 shadow-clay-light gsap-reveal',
        className,
      )}
    >
      <div className="mb-4">
        <h3 className="text-h3 font-semibold mb-1.5">Оставить заявку</h3>
        <p className="text-small text-text-muted leading-relaxed">
          Оставьте контакт и пару строк — перезвоним или напишем.
        </p>
      </div>

      {status === 'success' ? (
        <div
          className="rounded-[14px] border border-text-accent/20 bg-surface-accent/[0.06] px-4 py-5 text-small text-text-body leading-relaxed"
          role="status"
        >
          <p className="font-medium text-text-primary mb-1">Заявка отправлена</p>
          <p>Мы свяжемся с вами в ближайшее время.</p>
          <button
            type="button"
            className="mt-4 text-text-accent underline underline-offset-2 cursor-pointer bg-transparent border-none p-0 text-small"
            onClick={() => setStatus('idle')}
          >
            Отправить ещё одну заявку
          </button>
        </div>
      ) : (
        <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
          <input type="text" name="_honey" className="hidden" tabIndex={-1} autoComplete="off" />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block">
              <span className={LABEL_CLASS}>Email</span>
              <input
                type="email"
                name="email"
                autoComplete="email"
                placeholder="name@company.ru"
                className={INPUT_CLASS}
              />
            </label>

            <label className="block">
              <span className={LABEL_CLASS}>Телефон</span>
              <input
                type="tel"
                name="phone"
                autoComplete="tel"
                placeholder="+7 999 000-00-00"
                className={INPUT_CLASS}
              />
            </label>
          </div>

          <p className="text-small text-text-muted -mt-1">Достаточно заполнить одно из полей.</p>

          <label className="block">
            <span className={LABEL_CLASS}>Сообщение</span>
            <textarea
              name="message"
              required
              rows={4}
              placeholder="Кратко опишите задачу или размер команды"
              className={cn(INPUT_CLASS, 'resize-y min-h-[112px]')}
            />
          </label>

          {errorMessage ? (
            <p className="text-small text-red-600 leading-relaxed" role="alert">
              {errorMessage}
            </p>
          ) : null}

          <Button type="submit" variant="primary" className="w-full" disabled={status === 'submitting'}>
            {status === 'submitting' ? 'Отправляем…' : 'Отправить заявку'}
          </Button>
        </form>
      )}
    </div>
  )
}
