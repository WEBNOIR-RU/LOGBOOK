import { useEffect, useId, useState, type FormEvent } from "react";
import { Icon } from "../ui/Icon";
import { Modal } from "../ui/Modal";

type Step = "email" | "verify";

interface EditEmailModalProps {
  open: boolean;
  currentEmail: string;
  saving?: boolean;
  error?: string | null;
  info?: string | null;
  devCode?: string | null;
  onClose: () => void;
  onRequestCode: (email: string) => Promise<void>;
  onResendCode: (email: string) => Promise<void>;
  onVerify: (email: string, code: string) => Promise<void>;
}

export function EditEmailModal({
  open,
  currentEmail,
  saving = false,
  error = null,
  info = null,
  devCode = null,
  onClose,
  onRequestCode,
  onResendCode,
  onVerify,
}: EditEmailModalProps) {
  const titleId = useId();
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");

  useEffect(() => {
    if (!open) return;
    setStep("email");
    setEmail("");
    setCode("");
  }, [open, currentEmail]);

  async function handleRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next = email.trim().toLowerCase();
    if (!next) return;
    await onRequestCode(next);
    setStep("verify");
  }

  async function handleVerify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = code.trim();
    if (trimmed.length < 4) return;
    await onVerify(email.trim().toLowerCase(), trimmed);
  }

  return (
    <Modal open={open} onClose={onClose} labelledBy={titleId} panelClassName="max-w-md">
      <div className="mb-4 flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-50 text-blue-600">
          <Icon name="envelope" className="text-xl" />
        </div>
        <div className="min-w-0">
          <h3 id={titleId} className="text-lg font-semibold text-gray-800">
            {step === "email" ? "Смена email" : "Подтверждение"}
          </h3>
          <p className="truncate text-[12px] text-gray-500">
            Текущий: {currentEmail}
          </p>
        </div>
      </div>

      {step === "email" ? (
        <form className="space-y-3" onSubmit={(e) => void handleRequest(e)}>
          <label className="block space-y-1.5">
            <span className="text-[12px] font-medium text-gray-700">
              Новый email
            </span>
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
              required
              placeholder="new@example.com"
              className="w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm transition-all focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </label>
          <p className="text-[12px] text-gray-500">
            На новый адрес придёт код подтверждения. Действует 15 минут.
          </p>

          {error && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="rounded-full px-4 py-2 text-[12px] font-bold text-gray-600 transition-colors hover:bg-gray-100"
            >
              Отмена
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-full bg-blue-600 px-4 py-2 text-[12px] font-bold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              {saving ? "Отправка…" : "Отправить код"}
            </button>
          </div>
        </form>
      ) : (
        <form className="space-y-3" onSubmit={(e) => void handleVerify(e)}>
          <p className="text-sm text-gray-600">
            Код отправлен на{" "}
            <span className="font-semibold text-gray-800">{email}</span>
          </p>
          <label className="block space-y-1.5">
            <span className="text-[12px] font-medium text-gray-700">
              Код подтверждения
            </span>
            <input
              type="text"
              value={code}
              onChange={(event) => setCode(event.target.value)}
              inputMode="numeric"
              autoComplete="one-time-code"
              required
              placeholder="Код из письма"
              className="w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm transition-all focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </label>

          {devCode && (
            <p className="rounded-lg bg-gray-50 px-3 py-2 text-sm text-gray-600">
              Dev-код: <span className="font-mono font-bold">{devCode}</span>
            </p>
          )}

          {(info || error) && (
            <p
              className={`rounded-lg px-3 py-2 text-sm ${
                error
                  ? "bg-red-50 text-red-700"
                  : "bg-gray-50 text-gray-600"
              }`}
            >
              {error ?? info}
            </p>
          )}

          <div className="flex flex-col gap-2 pt-1">
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setStep("email");
                  setCode("");
                }}
                disabled={saving}
                className="rounded-full px-4 py-2 text-[12px] font-bold text-gray-600 transition-colors hover:bg-gray-100"
              >
                Назад
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-full bg-blue-600 px-4 py-2 text-[12px] font-bold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
              >
                {saving ? "Проверка…" : "Подтвердить"}
              </button>
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={() => void onResendCode(email.trim().toLowerCase())}
              className="text-left text-[12px] font-semibold text-blue-600 hover:text-blue-700 disabled:opacity-60"
            >
              Отправить код ещё раз
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
