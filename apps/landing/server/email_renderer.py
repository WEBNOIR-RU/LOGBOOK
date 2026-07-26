"""HTML and plain-text templates for business request notifications."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import UTC, datetime
from html import escape


@dataclass(frozen=True, slots=True)
class BusinessRequestEmailData:
    """User submission rendered into an outbound email."""

    email: str | None
    phone: str | None
    message: str
    submitted_at: datetime


def _display(value: str | None) -> str:
    return value.strip() if value and value.strip() else '—'


def render_plain(data: BusinessRequestEmailData) -> str:
    """Build a plain-text fallback for mail clients without HTML."""
    submitted = data.submitted_at.astimezone(UTC).strftime('%d.%m.%Y %H:%M UTC')
    return '\n'.join(
        [
            'Новая заявка на тариф «Для бизнеса»',
            'Лендинг log-book.tech',
            '',
            f'Email: {_display(data.email)}',
            f'Телефон: {_display(data.phone)}',
            '',
            'Сообщение:',
            data.message,
            '',
            f'Отправлено: {submitted}',
        ],
    )


def render_html(data: BusinessRequestEmailData) -> str:
    """Build a branded HTML email for the business inbox."""
    submitted = data.submitted_at.astimezone(UTC).strftime('%d.%m.%Y · %H:%M UTC')
    email = escape(_display(data.email))
    phone = escape(_display(data.phone))
    message = escape(data.message).replace('\n', '<br />')

    return f"""<!DOCTYPE html>
<html lang="ru">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Новая заявка — Логбук</title>
  </head>
  <body style="margin:0;padding:0;background-color:#f8f9fb;font-family:Arial,Helvetica,sans-serif;color:#111111;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f8f9fb;">
      <tr>
        <td align="center" style="padding:40px 16px;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;border-collapse:separate;border-spacing:0;">
            <tr>
              <td style="background-color:#0066ff;border-radius:20px 20px 0 0;padding:28px 32px;">
                <div style="font-size:22px;line-height:1.2;font-weight:700;color:#ffffff;letter-spacing:-0.02em;font-family:Consolas,'Courier New',monospace;">
                  // LOGBOOK
                </div>
                <div style="margin-top:10px;font-size:14px;line-height:1.5;color:rgba(255,255,255,0.88);">
                  Новая заявка с лендинга
                </div>
              </td>
            </tr>
            <tr>
              <td style="background-color:#ffffff;padding:32px;border-left:1px solid rgba(0,0,0,0.06);border-right:1px solid rgba(0,0,0,0.06);">
                <h1 style="margin:0 0 8px;font-size:22px;line-height:1.35;font-weight:700;color:#111111;">
                  Тариф «Для бизнеса»
                </h1>
                <p style="margin:0 0 24px;font-size:14px;line-height:1.6;color:#777777;">
                  Пользователь оставил сообщение через форму на сайте. Свяжитесь с ним по указанным контактам.
                </p>

                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom:20px;">
                  <tr>
                    <td style="padding:14px 16px;background-color:#f8f9fb;border-radius:14px 14px 0 0;border:1px solid rgba(0,0,0,0.06);border-bottom:none;">
                      <div style="font-size:11px;line-height:1.4;font-weight:700;color:#777777;text-transform:uppercase;letter-spacing:0.08em;">Email</div>
                      <div style="margin-top:6px;font-size:15px;line-height:1.5;color:#111111;">{email}</div>
                    </td>
                  </tr>
                  <tr>
                    <td style="padding:14px 16px;background-color:#f8f9fb;border-radius:0 0 14px 14px;border:1px solid rgba(0,0,0,0.06);">
                      <div style="font-size:11px;line-height:1.4;font-weight:700;color:#777777;text-transform:uppercase;letter-spacing:0.08em;">Телефон</div>
                      <div style="margin-top:6px;font-size:15px;line-height:1.5;color:#111111;">{phone}</div>
                    </td>
                  </tr>
                </table>

                <div style="font-size:11px;line-height:1.4;font-weight:700;color:#777777;text-transform:uppercase;letter-spacing:0.08em;margin-bottom:10px;">
                  Сообщение
                </div>
                <div style="padding:18px 20px;background-color:#e9eaf5;border-radius:16px;border:1px solid rgba(0,0,0,0.05);font-size:15px;line-height:1.65;color:#333333;">
                  {message}
                </div>
              </td>
            </tr>
            <tr>
              <td style="background-color:#ffffff;border-radius:0 0 20px 20px;padding:0 32px 28px;border:1px solid rgba(0,0,0,0.06);border-top:none;">
                <div style="height:1px;background-color:rgba(0,0,0,0.06);margin-bottom:18px;"></div>
                <p style="margin:0;font-size:12px;line-height:1.6;color:#777777;">
                  Отправлено {escape(submitted)} · log-book.tech
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>"""
