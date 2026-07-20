import { useId, useState, type InputHTMLAttributes, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Icon } from "../ui/Icon";

interface AuthFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  icon: string;
  label: string;
}

export function AuthField({
  icon,
  label,
  id,
  type = "text",
  className = "",
  ...props
}: AuthFieldProps) {
  const generatedId = useId();
  const fieldId = id ?? generatedId;
  const isPassword = type === "password";
  const [passwordVisible, setPasswordVisible] = useState(false);
  const inputType = isPassword && passwordVisible ? "text" : type;

  return (
    <label className="block" htmlFor={fieldId}>
      <span className="sr-only">{label}</span>
      <span className="relative flex items-center">
        <Icon
          name={icon}
          className="pointer-events-none absolute left-3.5 text-[1.05rem] text-secondary"
        />
        <input
          id={fieldId}
          type={inputType}
          className={`w-full rounded-xl border border-border-muted bg-white py-3 pl-11 text-[0.95rem] text-on-surface outline-none transition-[border-color,box-shadow] placeholder:text-secondary/70 focus:border-accent-blue focus:shadow-[0_0_0_3px_rgba(59,130,246,0.18)] ${
            isPassword ? "pr-11" : "pr-3.5"
          } ${className}`}
          {...props}
        />
        {isPassword && (
          <button
            type="button"
            tabIndex={-1}
            aria-label={passwordVisible ? "Скрыть пароль" : "Показать пароль"}
            aria-pressed={passwordVisible}
            className="absolute right-2.5 flex h-8 w-8 items-center justify-center rounded-lg text-secondary transition-colors hover:bg-surface-container-low hover:text-on-surface"
            onClick={(event) => {
              event.preventDefault();
              setPasswordVisible((current) => !current);
            }}
          >
            <Icon
              name={passwordVisible ? "eye-slash" : "eye"}
              className="text-[1.05rem]"
            />
          </button>
        )}
      </span>
    </label>
  );
}

interface AuthSubmitButtonProps {
  children: ReactNode;
  loading?: boolean;
  disabled?: boolean;
}

export function AuthSubmitButton({
  children,
  loading = false,
  disabled = false,
}: AuthSubmitButtonProps) {
  return (
    <button
      type="submit"
      disabled={disabled || loading}
      className="flex w-full items-center justify-center rounded-xl bg-accent-blue px-4 py-3.5 text-[1.05rem] font-bold text-white transition-[transform,opacity,background-color] hover:bg-[#2563eb] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
    >
      {loading ? "Подождите…" : children}
    </button>
  );
}

type SocialProvider = "vk" | "yandex";

function YandexMark() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" aria-hidden="true">
      <rect width="24" height="24" rx="6" fill="#FC3F1D" />
      <path
        d="M13.1 18.2h-2V5.8h2.7c2.2 0 3.6 1.25 3.6 3.2 0 1.45-.8 2.5-2 3L17.9 18.2h-2.2l-2.2-5.45H13.1V18.2Zm0-7h.65c1.05 0 1.7-.6 1.7-1.55s-.65-1.55-1.7-1.55H13.1v3.1Z"
        fill="#fff"
      />
    </svg>
  );
}

function VkWordmark() {
  return (
    <svg viewBox="0 0 28 16" className="h-4 w-7" aria-hidden="true">
      <path
        d="M14.55 15.2c-5.35 0-8.4-3.65-8.55-9.7h2.65c.08 4.45 2.05 6.35 3.6 6.75V5.5h2.55v4.55c1.45-.15 3-1.95 3.5-4.55h2.55c-.4 2.4-2.15 4.2-3.4 4.9 1.25.6 3.25 2.15 4 4.8h-2.75c-.6-1.85-2.05-3.25-3.9-3.4v3.4h-.65Z"
        fill="#fff"
      />
    </svg>
  );
}

interface AuthSocialProvidersProps {
  onSelect: (provider: SocialProvider) => void;
}

export function AuthSocialProviders({ onSelect }: AuthSocialProvidersProps) {
  return (
    <div className="mt-7">
      <div className="mb-5 flex items-center gap-3">
        <span className="h-px flex-1 bg-border-muted" />
        <span className="text-sm text-secondary">или</span>
        <span className="h-px flex-1 bg-border-muted" />
      </div>

      <div className="flex gap-3">
        <button
          type="button"
          aria-label="Войти через Яндекс ID"
          onClick={() => onSelect("yandex")}
          className="flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-[#2A2D35] px-3 text-[0.95rem] font-semibold text-white transition-[background-color,transform] hover:bg-[#353945] active:scale-[0.99]"
        >
          <YandexMark />
          <span>Яндекс ID</span>
        </button>
        <button
          type="button"
          aria-label="Войти через VK"
          onClick={() => onSelect("vk")}
          className="flex h-12 flex-1 items-center justify-center rounded-2xl bg-[#2A2D35] px-3 transition-[background-color,transform] hover:bg-[#353945] active:scale-[0.99]"
        >
          <VkWordmark />
        </button>
      </div>
    </div>
  );
}

interface AuthLegalNoteProps {
  mode: "login" | "register";
}

export function AuthLegalNote({ mode }: AuthLegalNoteProps) {
  const action =
    mode === "login" ? "Входя в аккаунт" : "Создавая аккаунт";

  return (
    <p className="mt-7 text-center text-[0.72rem] leading-relaxed text-secondary">
      {action}, вы принимаете{" "}
      <Link
        to="/legal/terms"
        className="underline underline-offset-2 transition-colors hover:text-on-surface"
      >
        Пользовательское соглашение
      </Link>{" "}
      и{" "}
      <Link
        to="/legal/privacy"
        className="underline underline-offset-2 transition-colors hover:text-on-surface"
      >
        Политику конфиденциальности
      </Link>
      , а также подтверждаете согласие на обработку персональных данных.
    </p>
  );
}
