import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { inviteCompanyMember, searchUsers, type ApiUserSearchHit } from "../../lib/api";
import { Icon } from "../ui/Icon";
import { Modal } from "../ui/Modal";

interface InviteCompanyMemberModalProps {
  open: boolean;
  companyId: number | null;
  onClose: () => void;
  onInvited: (displayName: string) => void;
}

function hitLabel(hit: ApiUserSearchHit): string {
  const full = [hit.name, hit.surname].filter(Boolean).join(" ").trim();
  return full || hit.login;
}

export function InviteCompanyMemberModal({
  open,
  companyId,
  onClose,
  onInvited,
}: InviteCompanyMemberModalProps) {
  const titleId = useId();
  const inputId = useId();
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<ApiUserSearchHit[]>([]);
  const [selected, setSelected] = useState<ApiUserSearchHit | null>(null);
  const [searching, setSearching] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const debounceRef = useRef<number | null>(null);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setHits([]);
    setSelected(null);
    setError(null);
    setSearching(false);
    setSubmitting(false);
  }, [open, companyId]);

  useEffect(() => {
    if (!open) return;
    if (debounceRef.current != null) {
      window.clearTimeout(debounceRef.current);
    }

    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setHits([]);
      setSearching(false);
      return;
    }

    if (
      selected &&
      (hitLabel(selected) === trimmed ||
        selected.login === trimmed ||
        selected.email === trimmed)
    ) {
      return;
    }

    setSearching(true);
    debounceRef.current = window.setTimeout(() => {
      void (async () => {
        try {
          const results = await searchUsers(trimmed);
          setHits(results);
          setError(null);
        } catch {
          setError("Не удалось выполнить поиск");
        } finally {
          setSearching(false);
        }
      })();
    }, 280);

    return () => {
      if (debounceRef.current != null) {
        window.clearTimeout(debounceRef.current);
      }
    };
  }, [open, query, selected]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (companyId == null || selected == null) {
      setError("Выберите сотрудника из списка");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await inviteCompanyMember(companyId, selected.id);
      onInvited(hitLabel(selected));
      onClose();
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "Не удалось отправить приглашение",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      labelledBy={titleId}
      panelClassName="max-w-md !p-0"
    >
      <form onSubmit={(event) => void handleSubmit(event)}>
        <div className="border-b border-border-muted px-5 py-4">
          <h2 id={titleId} className="text-[15px] font-bold text-on-surface">
            Пригласить сотрудника
          </h2>
          <p className="mt-0.5 text-[12px] text-on-surface-variant opacity-60">
            Найдите пользователя по email или логину
          </p>
        </div>

        <div className="space-y-3 px-5 py-4">
          <label htmlFor={inputId} className="block text-[12px] font-bold text-on-surface">
            Поиск
          </label>
          <input
            id={inputId}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setSelected(null);
            }}
            placeholder="email или логин"
            className="w-full rounded-xl border border-border-muted bg-white px-3 py-2.5 text-[13px] outline-none focus:border-primary"
            autoComplete="off"
          />

          {searching && (
            <p className="text-[12px] text-on-surface-variant opacity-60">
              Поиск…
            </p>
          )}

          {!searching && hits.length > 0 && (
            <ul className="max-h-48 overflow-y-auto rounded-xl border border-border-muted">
              {hits.map((hit) => (
                <li key={hit.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setSelected(hit);
                      setQuery(hitLabel(hit));
                      setHits([]);
                    }}
                    className={`flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-surface-container ${
                      selected?.id === hit.id ? "bg-primary/5" : ""
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-bold text-on-surface">
                        {hitLabel(hit)}
                      </p>
                      <p className="truncate text-[11px] text-on-surface-variant opacity-60">
                        {hit.email}
                      </p>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}

          {error && <p className="text-[12px] text-red-600">{error}</p>}
        </div>

        <div className="flex justify-end gap-2 border-t border-border-muted px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full px-4 py-2 text-[12px] font-bold text-on-surface-variant transition-colors hover:bg-surface-container"
          >
            Отмена
          </button>
          <button
            type="submit"
            disabled={submitting || selected == null || companyId == null}
            className="flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-[12px] font-bold text-on-primary transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            <Icon name="person_add" className="text-[14px]" />
            {submitting ? "Отправка…" : "Пригласить"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
