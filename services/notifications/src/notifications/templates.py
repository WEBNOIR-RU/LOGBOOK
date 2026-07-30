"""HTML email templates in LOGBOOK visual style (Cousine, monochrome)."""

from __future__ import annotations

from html import escape


def _shell(*, title: str, preheader: str, body_html: str) -> str:
    """Wrap content in the shared LOGBOOK email chrome."""
    safe_title = escape(title)
    safe_pre = escape(preheader)
    return f"""\
<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="color-scheme" content="light" />
  <title>{safe_title}</title>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Cousine:wght@400;700&amp;display=swap');
  </style>
</head>
<body style="margin:0;padding:0;background:#F7F7F5;color:#1b1b1b;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">{safe_pre}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0"
         style="background:#F7F7F5;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0"
               style="max-width:560px;background:#FCFCFB;border:1px solid #E7E7E4;
                      border-radius:12px;overflow:hidden;
                      font-family:Cousine,ui-monospace,Consolas,monospace;">
          <tr>
            <td style="padding:20px 28px;border-bottom:1px solid #E7E7E4;
                       background:#ffffff;">
              <div style="font-size:11px;font-weight:700;letter-spacing:0.14em;
                          text-transform:uppercase;color:#1b1b1b;">
                LOGBOOK
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;">
              {body_html}
            </td>
          </tr>
          <tr>
            <td style="padding:16px 28px 24px;border-top:1px solid #E7E7E4;
                       font-size:11px;line-height:1.5;color:#4c4546;
                       letter-spacing:0.04em;">
              Письмо отправлено автоматически. Если вы не ожидали это сообщение —
              просто проигнорируйте его.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
"""


def _btn_primary(href: str, label: str) -> str:
    return (
        f'<a href="{escape(href)}" '
        'style="display:inline-block;padding:12px 22px;background:#000000;'
        "color:#ffffff;text-decoration:none;font-size:13px;font-weight:700;"
        'letter-spacing:0.08em;text-transform:uppercase;border-radius:999px;">'
        f"{escape(label)}</a>"
    )


def _btn_secondary(href: str, label: str) -> str:
    return (
        f'<a href="{escape(href)}" '
        'style="display:inline-block;padding:12px 22px;background:#F3F2EF;'
        "color:#1b1b1b;text-decoration:none;font-size:13px;font-weight:700;"
        "letter-spacing:0.08em;text-transform:uppercase;border-radius:999px;"
        'border:1px solid #E7E7E4;">'
        f"{escape(label)}</a>"
    )


def render_otp_email(
    *,
    code: str,
    purpose: str,
    expires_minutes: int = 15,
) -> tuple[str, str, str]:
    """Build OTP email. Returns (subject, text, html)."""
    purpose_label = {
        "registration": "подтверждения регистрации",
        "email_change": "смены email",
    }.get(purpose, "подтверждения")
    subject = f"LOGBOOK — код {purpose_label}"
    text = (
        f"Ваш код {purpose_label}: {code}\n"
        f"Код действует {expires_minutes} минут.\n\n"
        "— LOGBOOK"
    )
    body = f"""
      <div style="font-size:11px;font-weight:700;letter-spacing:0.12em;
                  text-transform:uppercase;color:#4c4546;margin-bottom:12px;">
        Код подтверждения
      </div>
      <h1 style="margin:0 0 16px;font-size:24px;font-weight:700;line-height:1.25;
                 color:#1b1b1b;">
        {escape(purpose_label).capitalize()}
      </h1>
      <p style="margin:0 0 24px;font-size:14px;line-height:1.6;color:#4c4546;">
        Введите этот код в приложении LOGBOOK. Он действует
        {expires_minutes}&nbsp;минут.
      </p>
      <div style="margin:0 0 8px;padding:20px;background:#F3F2EF;border-radius:10px;
                  text-align:center;font-size:32px;font-weight:700;letter-spacing:0.28em;
                  color:#1b1b1b;">
        {escape(code)}
      </div>
    """
    return (
        subject,
        text,
        _shell(
            title=subject,
            preheader=f"Код: {code}",
            body_html=body,
        ),
    )


def render_folder_invite_email(
    *,
    inviter_name: str,
    folder_title: str,
    accept_url: str,
    decline_url: str,
) -> tuple[str, str, str]:
    """Build folder invite email with accept / decline CTAs."""
    subject = f"LOGBOOK — приглашение в папку «{folder_title}»"
    text = (
        f"{inviter_name} пригласил(а) вас в папку «{folder_title}».\n\n"
        f"Принять: {accept_url}\n"
        f"Отклонить: {decline_url}\n\n"
        "— LOGBOOK"
    )
    body = f"""
      <div style="font-size:11px;font-weight:700;letter-spacing:0.12em;
                  text-transform:uppercase;color:#4c4546;margin-bottom:12px;">
        Приглашение
      </div>
      <h1 style="margin:0 0 16px;font-size:24px;font-weight:700;line-height:1.25;
                 color:#1b1b1b;">
        Вас добавили в общую папку
      </h1>
      <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#4c4546;">
        <strong style="color:#1b1b1b;">{escape(inviter_name)}</strong>
        пригласил(а) вас в папку
        «<strong style="color:#1b1b1b;">{escape(folder_title)}</strong>».
        Примите приглашение, чтобы открыть доступ, или отклоните его.
      </p>
      <table role="presentation" cellpadding="0" cellspacing="0">
        <tr>
          <td style="padding-right:10px;">{_btn_primary(accept_url, "Принять")}</td>
          <td>{_btn_secondary(decline_url, "Отклонить")}</td>
        </tr>
      </table>
      <p style="margin:24px 0 0;font-size:12px;line-height:1.5;color:#7e7576;">
        Кнопка «Принять» откроет папку в LOGBOOK после входа в аккаунт.
      </p>
    """
    return (
        subject,
        text,
        _shell(
            title=subject,
            preheader=f"{inviter_name} · {folder_title}",
            body_html=body,
        ),
    )


def render_company_invite_email(
    *,
    inviter_name: str,
    company_name: str,
    accept_url: str,
    decline_url: str,
) -> tuple[str, str, str]:
    """Build company invite email with accept / decline CTAs."""
    subject = f"LOGBOOK — приглашение в компанию «{company_name}»"
    text = (
        f"{inviter_name} пригласил(а) вас в компанию «{company_name}».\n\n"
        f"Принять: {accept_url}\n"
        f"Отклонить: {decline_url}\n\n"
        "— LOGBOOK"
    )
    body = f"""
      <div style="font-size:11px;font-weight:700;letter-spacing:0.12em;
                  text-transform:uppercase;color:#4c4546;margin-bottom:12px;">
        Приглашение
      </div>
      <h1 style="margin:0 0 16px;font-size:24px;font-weight:700;line-height:1.25;
                 color:#1b1b1b;">
        Приглашение в компанию
      </h1>
      <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#4c4546;">
        <strong style="color:#1b1b1b;">{escape(inviter_name)}</strong>
        приглашает вас в
        «<strong style="color:#1b1b1b;">{escape(company_name)}</strong>».
      </p>
      <table role="presentation" cellpadding="0" cellspacing="0">
        <tr>
          <td style="padding-right:10px;">{_btn_primary(accept_url, "Принять")}</td>
          <td>{_btn_secondary(decline_url, "Отклонить")}</td>
        </tr>
      </table>
    """
    return (
        subject,
        text,
        _shell(
            title=subject,
            preheader=f"{inviter_name} · {company_name}",
            body_html=body,
        ),
    )


def render_quota_limit_email(*, title: str, body: str, app_url: str) -> tuple[str, str, str]:
    """Email when a Free user hits a monthly quota."""
    subject = title.strip() or "Лимит тарифа исчерпан"
    text_body = body.strip() or "Вы достигли лимита бесплатного тарифа."
    text = f"{subject}\n\n{text_body}\n\nТарифы: {app_url.rstrip('/')}/profile/plans\n"
    html_body = f"""
      <div style="font-size:11px;font-weight:700;letter-spacing:0.12em;
                  text-transform:uppercase;color:#4c4546;margin-bottom:12px;">
        Лимиты
      </div>
      <h1 style="margin:0 0 16px;font-size:24px;font-weight:700;line-height:1.25;
                 color:#1b1b1b;">
        {escape(subject)}
      </h1>
      <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#4c4546;">
        {escape(text_body)}
      </p>
      {_btn_primary(f"{app_url.rstrip('/')}/profile/plans", "Смотреть тарифы")}
    """
    return (
        subject,
        text,
        _shell(title=subject, preheader=text_body[:120], body_html=html_body),
    )


def render_plan_expiring_email(
    *,
    title: str,
    body: str,
    app_url: str,
) -> tuple[str, str, str]:
    """Email before paid plan period ends (not for owner)."""
    subject = title.strip() or "Подписка скоро закончится"
    text_body = body.strip() or "Продлите подписку, чтобы сохранить доступ."
    text = f"{subject}\n\n{text_body}\n\nТарифы: {app_url.rstrip('/')}/profile/plans\n"
    html_body = f"""
      <div style="font-size:11px;font-weight:700;letter-spacing:0.12em;
                  text-transform:uppercase;color:#4c4546;margin-bottom:12px;">
        Подписка
      </div>
      <h1 style="margin:0 0 16px;font-size:24px;font-weight:700;line-height:1.25;
                 color:#1b1b1b;">
        {escape(subject)}
      </h1>
      <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#4c4546;">
        {escape(text_body)}
      </p>
      {_btn_primary(f"{app_url.rstrip('/')}/profile/plans", "Продлить подписку")}
    """
    return (
        subject,
        text,
        _shell(title=subject, preheader=text_body[:120], body_html=html_body),
    )


def render_announcement_email(
    *,
    title: str,
    body: str,
    app_url: str,
) -> tuple[str, str, str]:
    """Platform announcement / broadcast email."""
    subject = title.strip() or "Объявление LOGBOOK"
    text_body = body.strip() or ""
    paragraphs = [
        f"<p style=\"margin:0 0 12px;font-size:14px;line-height:1.6;color:#4c4546;\">"
        f"{escape(part)}</p>"
        for part in text_body.split("\n")
        if part.strip()
    ]
    body_html_inner = "".join(paragraphs) or (
        "<p style=\"margin:0 0 12px;font-size:14px;line-height:1.6;color:#4c4546;\">"
        "Новое объявление в LOGBOOK.</p>"
    )
    text = f"{subject}\n\n{text_body}\n\nОткрыть: {app_url.rstrip('/')}/\n"
    html_body = f"""
      <div style="font-size:11px;font-weight:700;letter-spacing:0.12em;
                  text-transform:uppercase;color:#4c4546;margin-bottom:12px;">
        Объявление
      </div>
      <h1 style="margin:0 0 16px;font-size:24px;font-weight:700;line-height:1.25;
                 color:#1b1b1b;">
        {escape(subject)}
      </h1>
      {body_html_inner}
      <div style="margin-top:20px;">
        {_btn_primary(f"{app_url.rstrip('/')}/", "Открыть LOGBOOK")}
      </div>
    """
    return (
        subject,
        text,
        _shell(title=subject, preheader=text_body[:120] or subject, body_html=html_body),
    )
