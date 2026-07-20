import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { isAuthenticated } from "../../lib/auth";
import { AuthShell } from "./AuthShell";
import {
  AuthField,
  AuthLegalNote,
  AuthSocialProviders,
  AuthSubmitButton,
} from "./AuthFormBits";

const PROVIDER_LABELS: Record<string, string> = {
  yandex: "Яндекс ID",
  vk: "VK",
};

export function RegisterPage() {
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [surname, setSurname] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (isAuthenticated()) {
    return <Navigate to="/" replace />;
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setInfo(null);

    if (!accepted) {
      setError("Нужно принять условия использования");
      return;
    }
    if (password.length < 8) {
      setError("Пароль должен быть не короче 8 символов");
      return;
    }
    if (password !== passwordConfirm) {
      setError("Пароли не совпадают");
      return;
    }

    setLoading(true);
    try {
      await new Promise((resolve) => setTimeout(resolve, 450));
      navigate("/login", {
        replace: true,
        state: {
          notice:
            "Регистрация через API скоро будет подключена. Войдите существующим аккаунтом.",
        },
      });
    } finally {
      setLoading(false);
    }
  }

  function onSocial(provider: "yandex" | "vk") {
    setError(null);
    setInfo(
      `Регистрация через ${PROVIDER_LABELS[provider]} скоро будет подключена.`,
    );
  }

  return (
    <AuthShell>
      <img
        src="/logo.png"
        alt="ЛОГБУК"
        className="mb-7 h-11 w-11 rounded-xl object-cover shadow-sm"
      />

      <h2 className="mb-7 text-[2rem] font-bold leading-none tracking-tight text-on-surface">
        Создать
      </h2>

      <form className="flex flex-col gap-3.5" onSubmit={onSubmit} noValidate>
        <AuthField
          icon="person"
          label="Имя"
          type="text"
          name="name"
          autoComplete="given-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Имя"
        />
        <AuthField
          icon="person"
          label="Фамилия"
          type="text"
          name="surname"
          autoComplete="family-name"
          value={surname}
          onChange={(event) => setSurname(event.target.value)}
          placeholder="Фамилия"
        />
        <AuthField
          icon="envelope"
          label="Email"
          type="email"
          name="email"
          autoComplete="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="email@example.com"
        />
        <AuthField
          icon="lock"
          label="Пароль"
          type="password"
          name="password"
          autoComplete="new-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder="Пароль"
        />
        <AuthField
          icon="lock"
          label="Повтор пароля"
          type="password"
          name="passwordConfirm"
          autoComplete="new-password"
          required
          value={passwordConfirm}
          onChange={(event) => setPasswordConfirm(event.target.value)}
          placeholder="Повтор пароля"
        />

        <label className="flex items-start gap-2.5 pt-1 text-[0.78rem] leading-snug text-secondary">
          <input
            type="checkbox"
            checked={accepted}
            onChange={(event) => setAccepted(event.target.checked)}
            className="mt-0.5 h-4 w-4 shrink-0 rounded border-border-muted accent-accent-blue"
          />
          <span>
            Соглашаюсь с условиями и политикой обработки персональных данных
          </span>
        </label>

        {info && !error && (
          <p className="rounded-lg bg-surface-container-low px-3 py-2 text-sm text-on-surface-variant">
            {info}
          </p>
        )}

        {error && (
          <p className="rounded-lg bg-error-container px-3 py-2 text-sm text-on-error-container">
            {error}
          </p>
        )}

        <AuthSubmitButton loading={loading}>Создать аккаунт</AuthSubmitButton>
      </form>

      <AuthSocialProviders onSelect={onSocial} />

      <p className="mt-6 text-center text-sm text-secondary">
        Уже есть аккаунт?{" "}
        <Link
          to="/login"
          className="font-semibold text-accent-blue transition-colors hover:text-[#2563eb]"
        >
          Войти
        </Link>
      </p>

      <AuthLegalNote mode="register" />
    </AuthShell>
  );
}
