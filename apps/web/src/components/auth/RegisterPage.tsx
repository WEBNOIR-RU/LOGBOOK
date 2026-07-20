import { useState, type FormEvent } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import {
  isAuthenticated,
  registerResendRequest,
  registerStartRequest,
  registerVerifyRequest,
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

const STEP_EASE = [0.22, 1, 0.36, 1] as const;

type Step = "form" | "verify";

export function RegisterPage() {
  const navigate = useNavigate();
  const reduceMotion = useReducedMotion();
  const [step, setStep] = useState<Step>("form");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [code, setCode] = useState("");
  const [devCode, setDevCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (isAuthenticated()) {
    return <Navigate to="/" replace />;
  }

  async function onSubmitForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setInfo(null);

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
      const result = await registerStartRequest(email.trim(), password);
      setDevCode(result.dev_code ?? null);
      setInfo(`Код отправлен на ${result.email}. Действует 15 минут.`);
      setStep("verify");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка регистрации");
    } finally {
      setLoading(false);
    }
  }

  async function onSubmitVerify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setInfo(null);

    const trimmed = code.trim();
    if (trimmed.length < 4) {
      setError("Введите код из письма");
      return;
    }

    setLoading(true);
    try {
      const tokens = await registerVerifyRequest(email.trim(), trimmed);
      setTokens(tokens);
      navigate("/", { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка подтверждения");
    } finally {
      setLoading(false);
    }
  }

  async function onResend() {
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      const result = await registerResendRequest(email.trim());
      setDevCode(result.dev_code ?? null);
      setInfo("Новый код отправлен. Действует 15 минут.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось отправить код");
    } finally {
      setLoading(false);
    }
  }

  async function onSocial(provider: "yandex" | "vk") {
    setError(null);
    setInfo(null);
    if (provider !== "vk") {
      setInfo(
        `Регистрация через ${PROVIDER_LABELS[provider]} скоро будет подключена.`,
      );
      return;
    }
    setLoading(true);
    try {
      const url = await startVkAuth("register");
      window.location.assign(url);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Не удалось начать регистрацию через VK",
      );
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

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={step}
          initial={
            reduceMotion ? { opacity: 1, x: 0 } : { opacity: 0, x: -48 }
          }
          animate={{ opacity: 1, x: 0 }}
          exit={reduceMotion ? { opacity: 0 } : { opacity: 0, x: -48 }}
          transition={{
            duration: reduceMotion ? 0.01 : 0.32,
            ease: STEP_EASE,
          }}
        >
          <h2 className="mb-7 text-[2rem] font-bold leading-none tracking-tight text-on-surface">
            {step === "form" ? "Создать" : "Подтверждение"}
          </h2>

          {step === "form" ? (
            <form
              className="flex flex-col gap-3.5"
              onSubmit={onSubmitForm}
              noValidate
            >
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

              <AuthSubmitButton loading={loading}>
                Создать аккаунт
              </AuthSubmitButton>
            </form>
          ) : (
            <form
              className="flex flex-col gap-3.5"
              onSubmit={onSubmitVerify}
              noValidate
            >
              <p className="text-sm text-on-surface-variant">
                Введите код, отправленный на{" "}
                <span className="font-semibold text-on-surface">{email}</span>
              </p>
              <AuthField
                icon="shield"
                label="Код подтверждения"
                type="text"
                name="code"
                inputMode="numeric"
                autoComplete="one-time-code"
                required
                value={code}
                onChange={(event) => setCode(event.target.value)}
                placeholder="Код из письма"
              />

              {devCode && (
                <p className="rounded-lg bg-surface-container-low px-3 py-2 text-sm text-on-surface-variant">
                  Dev-код:{" "}
                  <span className="font-mono font-bold">{devCode}</span>
                </p>
              )}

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

              <AuthSubmitButton loading={loading}>Подтвердить</AuthSubmitButton>

              <button
                type="button"
                disabled={loading}
                onClick={() => void onResend()}
                className="text-sm font-semibold text-accent-blue transition-colors hover:text-[#2563eb] disabled:opacity-60"
              >
                Отправить код ещё раз
              </button>

              <button
                type="button"
                disabled={loading}
                onClick={() => {
                  setStep("form");
                  setCode("");
                  setDevCode(null);
                  setError(null);
                  setInfo(null);
                }}
                className="text-sm text-secondary underline underline-offset-2 transition-colors hover:text-on-surface"
              >
                Изменить email
              </button>
            </form>
          )}

          {step === "form" && <AuthSocialProviders onSelect={onSocial} />}
        </motion.div>
      </AnimatePresence>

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
    </>
  );
}
