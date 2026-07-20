import { useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import {
  isAuthenticated,
  loginRequest,
  setTokens,
  startVkAuth,
} from "../../lib/auth";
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

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const notice =
    (location.state as { notice?: string } | null)?.notice ?? null;
  const [email, setEmail] = useState("timofej.makarenko@mail.ru");
  const [password, setPassword] = useState("");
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
    setLoading(true);
    try {
      const tokens = await loginRequest(email.trim(), password);
      setTokens(tokens);
      navigate("/", { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка входа");
    } finally {
      setLoading(false);
    }
  }

  async function onSocial(provider: "yandex" | "vk") {
    setError(null);
    setInfo(null);
    if (provider !== "vk") {
      setInfo(
        `Вход через ${PROVIDER_LABELS[provider]} скоро будет подключён. Пока используйте email и пароль.`,
      );
      return;
    }
    setLoading(true);
    try {
      const url = await startVkAuth("login");
      window.location.assign(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось начать вход через VK");
      setLoading(false);
    }
  }

  return (
    <>
      <img
        src="/logo.png"
        alt="ЛОГБУК"
        className="mb-7 h-11 w-11 rounded-xl object-cover shadow-sm"
      />

      <h2 className="mb-7 text-[2rem] font-bold leading-none tracking-tight text-on-surface">
        Войти
      </h2>

      <form className="flex flex-col gap-3.5" onSubmit={onSubmit} noValidate>
        <AuthField
          icon="person"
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
          autoComplete="current-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder="••••••••••"
        />

        <div className="flex justify-end pt-0.5">
          <button
            type="button"
            className="text-sm text-secondary underline underline-offset-2 transition-colors hover:text-on-surface"
            onClick={() =>
              setInfo("Восстановление пароля скоро будет доступно")
            }
          >
            Забыли пароль?
          </button>
        </div>

        {(notice || info) && !error && (
          <p className="rounded-lg bg-surface-container-low px-3 py-2 text-sm text-on-surface-variant">
            {info ?? notice}
          </p>
        )}

        {error && (
          <p className="rounded-lg bg-error-container px-3 py-2 text-sm text-on-error-container">
            {error}
          </p>
        )}

        <AuthSubmitButton loading={loading}>Войти</AuthSubmitButton>
      </form>

      <AuthSocialProviders onSelect={onSocial} />

      <p className="mt-6 text-center text-sm text-secondary">
        Нет аккаунта?{" "}
        <Link
          to="/register"
          className="font-semibold text-accent-blue transition-colors hover:text-[#2563eb]"
        >
          Зарегистрируйтесь
        </Link>
      </p>

      <AuthLegalNote mode="login" />
    </>
  );
}
