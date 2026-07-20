import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { formatMemberCount } from "../../lib/archive";
import { searchUsers, type ApiUserSearchHit } from "../../lib/api";
import type { Area } from "../../types";
import { Icon } from "../ui/Icon";
import { Modal } from "../ui/Modal";

interface ShareFolderModalProps {
  open: boolean;
  area: Area | null;
  onClose: () => void;
  /** Called with selected user id and display label. */
  onShare: (userId: number, displayName: string) => void;
}

function hitLabel(hit: ApiUserSearchHit): string {
  const full = [hit.name, hit.surname].filter(Boolean).join(" ").trim();
  return full || hit.login;
}

export function ShareFolderModal({
  open,
  area,
  onClose,
  onShare,
}: ShareFolderModalProps) {
  const titleId = useId();
  const inputId = useId();
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<ApiUserSearchHit[]>([]);
  const [selected, setSelected] = useState<ApiUserSearchHit | null>(null);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const debounceRef = useRef<number | null>(null);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setHits([]);
    setSelected(null);
    setError(null);
    setSearching(false);
  }, [open, area?.id]);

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
          setHits([]);
          setError("Не удалось найти пользователей");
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
  }, [query, open, selected]);

  if (!area) return null;

  const memberLabel = formatMemberCount(area.memberCount ?? 1);
  const isAlreadyShared = area.visibility === "shared";
  const trimmedQuery = query.trim();
  const showHits = hits.length > 0 && !selected;
  const showEmpty =
    !selected &&
    !searching &&
    trimmedQuery.length >= 2 &&
    hits.length === 0 &&
    !error;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!selected) {
      setError("Выберите пользователя из списка");
      return;
    }
    onShare(selected.id, hitLabel(selected));
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      labelledBy={titleId}
      panelClassName="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface-container text-on-surface">
            <Icon name="share" className="text-[20px]" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="text-[16px] font-bold text-on-surface">
              Поделиться папкой
            </h2>
            <p className="mt-0.5 truncate text-[12px] text-on-surface-variant opacity-70">
              {area.title}
              {isAlreadyShared ? ` · ${memberLabel}` : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-container"
            aria-label="Закрыть"
          >
            <Icon name="close" className="text-[14px]" />
          </button>
        </div>

        <p className="text-[13px] leading-relaxed text-on-surface-variant opacity-70">
          Пригласите человека по логину или email. Папка появится у него в рабочей
          области как общая.
        </p>

        <div className="space-y-2">
          <label
            htmlFor={inputId}
            className="block text-[11px] font-bold text-on-surface-variant"
          >
            Логин или email
          </label>
          <div className="relative">
            <Icon
              name="person_add"
              className="pointer-events-none absolute left-3.5 top-1/2 z-10 -translate-y-1/2 text-[15px] text-on-surface-variant opacity-50"
            />
            <input
              id={inputId}
              type="text"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setSelected(null);
                setError(null);
              }}
              placeholder="user@mail.ru или login"
              autoComplete="off"
              className="w-full rounded-xl border border-border-muted bg-white py-3 pl-10 pr-3 text-[13px] outline-none focus:border-primary/30 focus:ring-2 focus:ring-primary/15"
            />
          </div>

          {/* Reserved status line — always same height */}
          <p
            className={[
              "min-h-[16px] text-[11px] leading-4",
              error
                ? "font-medium text-red-600"
                : searching
                  ? "text-on-surface-variant opacity-60"
                  : selected
                    ? "font-medium text-accent-emerald"
                    : "text-transparent",
            ].join(" ")}
            aria-live="polite"
          >
            {error
              ? error
              : searching
                ? "Поиск…"
                : selected
                  ? `Выбран: ${hitLabel(selected)}`
                  : "\u00a0"}
          </p>

          {/* Reserved results panel — fixed height, no layout jump */}
          <div
            className="h-[220px] overflow-y-auto rounded-xl border border-border-muted bg-surface-panel/40"
            role="listbox"
            aria-label="Результаты поиска"
          >
            {selected ? (
              <div className="flex h-full flex-col items-center justify-center gap-3 px-5 text-center">
                <div className="relative">
                  {selected.avatar_url ? (
                    <img
                      src={selected.avatar_url}
                      alt=""
                      className="h-14 w-14 rounded-full object-cover ring-2 ring-accent-emerald/30"
                    />
                  ) : (
                    <div className="flex h-14 w-14 items-center justify-center rounded-full bg-accent-emerald/15 text-[16px] font-bold text-accent-emerald ring-2 ring-accent-emerald/25">
                      {hitLabel(selected).slice(0, 1).toUpperCase()}
                    </div>
                  )}
                  <span className="absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-white text-accent-emerald shadow-sm">
                    <Icon name="check_circle" className="text-[16px]" filled />
                  </span>
                </div>
                <div className="min-w-0">
                  <p className="truncate text-[14px] font-bold text-on-surface">
                    {hitLabel(selected)}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-on-surface-variant opacity-65">
                    {selected.login} · {selected.email}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelected(null);
                    setHits([]);
                  }}
                  className="rounded-full border border-border-muted bg-white px-3 py-1.5 text-[11px] font-bold text-on-surface-variant transition-colors hover:border-accent-blue/40 hover:text-accent-blue"
                >
                  Выбрать другого
                </button>
              </div>
            ) : showHits ? (
              <ul className="flex flex-col gap-1.5 p-2">
                {hits.map((hit) => {
                  const label = hitLabel(hit);
                  const initial = label.slice(0, 1).toUpperCase();
                  return (
                    <li key={hit.id}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={false}
                        onClick={() => {
                          setSelected(hit);
                          setQuery(label);
                          setHits([]);
                          setError(null);
                        }}
                        className="group flex w-full items-center gap-3 rounded-xl border border-transparent bg-white px-3 py-2.5 text-left shadow-sm ring-1 ring-black/[0.04] transition-all hover:border-accent-blue/35 hover:bg-accent-blue/[0.04] hover:shadow-md hover:ring-accent-blue/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue/40"
                      >
                        {hit.avatar_url ? (
                          <img
                            src={hit.avatar_url}
                            alt=""
                            className="h-10 w-10 shrink-0 rounded-full object-cover"
                          />
                        ) : (
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-[13px] font-bold text-on-primary">
                            {initial}
                          </span>
                        )}
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13px] font-bold text-on-surface">
                            {label}
                          </span>
                          <span className="mt-0.5 block truncate text-[11px] text-on-surface-variant opacity-60">
                            <span className="font-medium text-on-surface/70">
                              {hit.login}
                            </span>
                            {" · "}
                            {hit.email}
                          </span>
                        </span>
                        <Icon
                          name="chevron_right"
                          className="shrink-0 text-[14px] text-on-surface-variant opacity-30 transition-all group-hover:translate-x-0.5 group-hover:text-accent-blue group-hover:opacity-100"
                        />
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="flex h-full flex-col items-center justify-center gap-1.5 px-6 text-center">
                <Icon
                  name="search"
                  className="text-[22px] text-on-surface-variant opacity-35"
                />
                <p className="text-[12px] text-on-surface-variant opacity-55">
                  {trimmedQuery.length < 2
                    ? "Введите минимум 2 символа для поиска"
                    : searching
                      ? "Ищем пользователей…"
                      : showEmpty
                        ? "Никого не нашли — проверьте логин или email"
                        : "Результаты появятся здесь"}
                </p>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full px-4 py-2.5 text-[12px] font-bold text-on-surface-variant transition-colors hover:bg-surface-container"
          >
            Отмена
          </button>
          <button
            type="submit"
            disabled={!selected}
            className="rounded-full bg-primary px-5 py-2.5 text-[12px] font-bold text-on-primary transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Пригласить
          </button>
        </div>
      </form>
    </Modal>
  );
}
