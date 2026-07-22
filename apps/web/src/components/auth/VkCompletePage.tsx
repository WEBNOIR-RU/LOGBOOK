import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { exchangeVkTicket, setTokens } from "../../lib/auth";
import { VkLogo } from "./VkLogo";

/** Completes VK OAuth: exchanges one-time ticket for JWT, then enters the app. */
export function VkCompletePage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const oauthError = params.get("error");
    if (oauthError) {
      setError(decodeURIComponent(oauthError));
      return;
    }

    const ticket = params.get("ticket");
    if (!ticket) {
      setError("Нет ticket для завершения входа");
      return;
    }

    let cancelled = false;
    void (async () => {
      try {
        const tokens = await exchangeVkTicket(ticket);
        if (cancelled) return;
        setTokens(tokens);
        navigate("/", { replace: true });
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Ошибка входа через VK");
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [params, navigate]);

  return (
    <div className="flex min-h-[var(--app-height)] flex-col items-center justify-center bg-[radial-gradient(ellipse_at_top,_#e8eefc_0%,_#f5f6fb_55%,_#eceff7_100%)] px-6">
      <div className="w-full max-w-sm rounded-3xl bg-white px-7 py-9 text-center shadow-[0_24px_80px_rgba(40,45,120,0.18)]">
        <img
          src="/logo.png"
          alt="ЛОГБУК"
          className="mx-auto mb-6 h-11 w-11 rounded-xl object-cover"
        />
        {error ? (
          <>
            <h1 className="mb-3 text-xl font-bold text-on-surface">
              Не удалось войти
            </h1>
            <p className="mb-6 text-sm text-on-surface-variant">{error}</p>
            <Link
              to="/login"
              className="inline-flex rounded-full bg-accent-blue px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#2563eb]"
            >
              К входу
            </Link>
          </>
        ) : (
          <>
            <VkLogo className="mx-auto mb-5 h-12 w-12" alt="VK" />
            <h1 className="mb-2 text-xl font-bold text-on-surface">
              Вход через VK
            </h1>
            <p className="text-sm text-on-surface-variant">Завершаем авторизацию…</p>
          </>
        )}
      </div>
    </div>
  );
}
