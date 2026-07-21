import { useId, useState, type InputHTMLAttributes, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Icon } from "../ui/Icon";
import { VkButton } from "./VkButton";
import { YandexIdButton } from "./YandexIdButton";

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

interface AuthFormAlertProps {
  error?: string | null;
  info?: string | null;
  notice?: string | null;
}

/** Фиксированная высота — форма не прыгает при появлении ошибки. */
export function AuthFormAlert({ error, info, notice }: AuthFormAlertProps) {
  const message = error ?? info ?? notice ?? null;
  const isError = Boolean(error);

  return (
    <div
      className="auth-form-alert"
      role={message ? "alert" : "status"}
      aria-live="polite"
      aria-atomic="true"
    >
      {message ? (
        <p
          className={
            isError
              ? "rounded-md bg-error-container px-2 py-1 text-xs leading-tight text-on-error-container"
              : "rounded-md bg-surface-container-low px-2 py-1 text-xs leading-tight text-on-surface-variant"
          }
        >
          {message}
        </p>
      ) : null}
    </div>
  );
}

type SocialProvider = "vk" | "yandex";

interface AuthSocialProvidersProps {
  onSelect: (provider: SocialProvider) => void;
}

export function AuthSocialProviders({ onSelect }: AuthSocialProvidersProps) {
  return (
    <div className="mt-4">
      <div className="mb-2 flex items-center gap-3">
        <span className="h-px flex-1 bg-border-muted" />
        <span className="text-xs text-secondary">или</span>
        <span className="h-px flex-1 bg-border-muted" />
      </div>

      <div className="flex items-center justify-center gap-2.5">
        <YandexIdButton
          aria-label="Войти с Яндекс ID"
          onClick={() => onSelect("yandex")}
        />
        <VkButton
          aria-label="Войти через VK"
          onClick={() => onSelect("vk")}
        />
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
    <p className="mt-4 text-center text-[0.72rem] leading-relaxed text-secondary">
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
