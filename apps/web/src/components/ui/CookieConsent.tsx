import { useEffect, useId, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "./Icon";
import { LiquidGlass } from "./LiquidGlass";
import { Modal } from "./Modal";

const COOKIE_CONSENT_KEY = "logbook.cookie-consent.v1";

type ConsentValue = "accepted" | "necessary";

function readConsent(): ConsentValue | null {
  try {
    const value = localStorage.getItem(COOKIE_CONSENT_KEY);
    if (value === "accepted" || value === "necessary") return value;
    return null;
  } catch {
    return null;
  }
}

function writeConsent(value: ConsentValue) {
  try {
    localStorage.setItem(COOKIE_CONSENT_KEY, value);
  } catch {
    // Ignore quota / private mode errors.
  }
}

function PrivacyPolicyModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const titleId = useId();

  return (
    <Modal open={open} onClose={onClose} labelledBy={titleId} panelClassName="max-w-lg !p-0">
      <div className="flex items-start justify-between gap-3 border-b border-border-muted px-5 py-4">
        <div>
          <h2 id={titleId} className="text-[15px] font-bold text-on-surface">
            Политика cookies и конфиденциальности
          </h2>
          <p className="mt-0.5 text-[12px] text-on-surface-variant opacity-60">
            Кратко о том, какие данные мы используем
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-container"
          aria-label="Закрыть"
        >
          <Icon name="close" className="text-[14px]" />
        </button>
      </div>

      <div className="max-h-[360px] space-y-3 overflow-y-auto px-5 py-4 text-[12px] leading-relaxed text-on-surface-variant">
        <p>
          Мы используем cookies и похожие технологии, чтобы сайт работал стабильно,
          запоминал ваши настройки и помогал улучшать ЛОГБУК.
        </p>
        <p>
          <span className="font-bold text-on-surface">Необходимые cookies</span> —
          нужны для входа, безопасности и сохранения базовых предпочтений. Без них
          сервис может работать некорректно.
        </p>
        <p>
          <span className="font-bold text-on-surface">Аналитические cookies</span> —
          помогают понять, какими разделами пользуются чаще, и что стоит улучшить.
          Их можно отключить, выбрав «Только необходимые».
        </p>
        <p>
          Персональные данные аккаунта обрабатываются для предоставления функций
          архива, общих папок и поддержки. Мы не продаём данные третьим лицам.
        </p>
        <p>
          Продолжая пользоваться сервисом после согласия, вы подтверждаете, что
          ознакомились с этой политикой. Решение можно изменить позже, очистив
          данные сайта в браузере.
        </p>
      </div>

      <div className="border-t border-border-muted px-5 py-3">
        <button
          type="button"
          onClick={onClose}
          className="w-full rounded-full bg-primary px-4 py-2.5 text-[12px] font-bold text-on-primary transition-opacity hover:opacity-90"
        >
          Понятно
        </button>
      </div>
    </Modal>
  );
}

export function CookieConsent() {
  const [visible, setVisible] = useState(false);
  const [policyOpen, setPolicyOpen] = useState(false);
  const [isActive, setIsActive] = useState(false);

  useEffect(() => {
    if (readConsent()) return;
    setVisible(true);
    const frame = window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => setIsActive(true));
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  const dismiss = (value: ConsentValue) => {
    writeConsent(value);
    setIsActive(false);
    window.setTimeout(() => setVisible(false), 280);
  };

  if (!visible || typeof document === "undefined") return null;

  return createPortal(
    <>
      <div
        className={`safe-x fixed inset-x-0 bottom-0 z-[220] p-3 pb-[calc(0.75rem+var(--mobile-dock-clearance))] transition-all duration-300 ease-gemini sm:p-4 md:pb-[calc(1rem+env(safe-area-inset-bottom,0px))] ${
          isActive ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0"
        }`}
        role="dialog"
        aria-modal="false"
        aria-label="Согласие на использование cookies"
      >
        <div className="mx-auto w-full max-w-3xl">
          <LiquidGlass innerClassName="px-4 py-4 sm:px-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between sm:gap-4">
              <div className="min-w-0 flex-1">
                <div className="mb-1.5 inline-flex items-center gap-1.5 rounded-full bg-[#2563eb] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-white">
                  <Icon name="shield" className="text-[11px]" />
                  Cookies
                </div>
                <h2 className="text-[14px] font-bold text-on-surface sm:text-[15px]">
                  Мы используем cookies
                </h2>
                <p className="mt-1 text-[12px] leading-relaxed text-on-surface-variant">
                  Чтобы сервис работал корректно и мы понимали, что улучшать. Вы можете
                  принять все cookies или оставить только необходимые.{" "}
                  <button
                    type="button"
                    onClick={() => setPolicyOpen(true)}
                    className="font-bold text-[#2563eb] underline-offset-2 hover:underline"
                  >
                    Политика конфиденциальности
                  </button>
                </p>
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => dismiss("necessary")}
                  className="rounded-full border border-[#2563eb]/25 bg-white/85 px-3.5 py-2 text-[11px] font-bold text-[#2563eb] backdrop-blur-sm transition-colors hover:bg-[#eff6ff]"
                >
                  Только необходимые
                </button>
                <button
                  type="button"
                  onClick={() => dismiss("accepted")}
                  className="rounded-full bg-[#2563eb] px-4 py-2 text-[11px] font-bold text-white transition-colors hover:bg-[#1d4ed8]"
                >
                  Принять все
                </button>
              </div>
            </div>
          </LiquidGlass>
        </div>
      </div>

      <PrivacyPolicyModal open={policyOpen} onClose={() => setPolicyOpen(false)} />
    </>,
    document.body,
  );
}
