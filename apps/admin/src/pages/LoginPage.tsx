import { useState, type FormEvent } from "react";
import { motion } from "motion/react";
import { api, type TokenPair } from "../lib/api";
import { setTokens } from "../lib/auth";

type Props = {
  onSuccess: () => void;
};

export function LoginPage({ onSuccess }: Props) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const tokens = await api<TokenPair>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      setTokens(tokens.access_token, tokens.refresh_token, tokens.session_id);
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка входа");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen mesh-gradient flex items-center justify-center p-6">
      <motion.form
        onSubmit={onSubmit}
        className="w-full max-w-sm panel p-8 space-y-5"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: [0.2, 1, 0.2, 1] }}
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <img src="/logo.png" alt="" className="h-8 w-8 object-contain" />
            <h1 className="text-xl font-bold m-0 tracking-wide">ЛОГБУК</h1>
          </div>
          <p className="text-sm text-secondary m-0">Вход в админ-панель</p>
        </div>

        <label className="field">
          <span className="text-xs text-secondary">Email</span>
          <input
            type="email"
            autoComplete="username"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>

        <label className="field">
          <span className="text-xs text-secondary">Пароль</span>
          <input
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>

        {error ? <p className="text-sm text-error m-0">{error}</p> : null}

        <button type="submit" className="btn w-full" disabled={loading}>
          {loading ? "Вход…" : "Войти"}
        </button>
      </motion.form>
    </div>
  );
}
