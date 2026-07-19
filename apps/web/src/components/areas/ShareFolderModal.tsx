import { useEffect, useId, useState, type FormEvent } from "react";
import { formatMemberCount } from "../../lib/archive";
import type { Area } from "../../types";
import { Icon } from "../ui/Icon";
import { Modal } from "../ui/Modal";

interface ShareFolderModalProps {
  open: boolean;
  area: Area | null;
  onClose: () => void;
  onShare: (inviteHandle: string) => void;
}

export function ShareFolderModal({
  open,
  area,
  onClose,
  onShare,
}: ShareFolderModalProps) {
  const titleId = useId();
  const inputId = useId();
  const [inviteHandle, setInviteHandle] = useState("");

  useEffect(() => {
    if (!open) return;
    setInviteHandle("");
  }, [open, area?.id]);

  if (!area) return null;

  const memberLabel = formatMemberCount(area.memberCount ?? 1);
  const isAlreadyShared = area.visibility === "shared";

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const value = inviteHandle.trim();
    if (!value) return;
    onShare(value);
  };

  return (
    <Modal open={open} onClose={onClose} labelledBy={titleId} panelClassName="max-w-md">
      <form onSubmit={handleSubmit} className="space-y-4 p-5">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface-container text-on-surface">
            <Icon name="share" className="text-[18px]" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="text-[15px] font-bold text-on-surface">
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
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-container"
            aria-label="Закрыть"
          >
            <Icon name="close" className="text-[14px]" />
          </button>
        </div>

        <p className="text-[12px] leading-relaxed text-on-surface-variant opacity-70">
          Пригласите человека по логину или email. Папка появится у него в рабочей
          области как общая.
        </p>

        <div className="space-y-1.5">
          <label
            htmlFor={inputId}
            className="block text-[11px] font-bold text-on-surface-variant"
          >
            Логин или email
          </label>
          <div className="relative">
            <Icon
              name="person_add"
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[14px] text-on-surface-variant opacity-50"
            />
            <input
              id={inputId}
              type="text"
              value={inviteHandle}
              onChange={(event) => setInviteHandle(event.target.value)}
              placeholder="user@mail.ru или login"
              autoComplete="off"
              className="w-full rounded-xl border border-border-muted bg-white py-2.5 pl-9 pr-3 text-[13px] outline-none focus:border-primary/30 focus:ring-2 focus:ring-primary/15"
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full px-3.5 py-2 text-[11px] font-bold text-on-surface-variant transition-colors hover:bg-surface-container"
          >
            Отмена
          </button>
          <button
            type="submit"
            disabled={!inviteHandle.trim()}
            className="rounded-full bg-primary px-4 py-2 text-[11px] font-bold text-on-primary transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Пригласить
          </button>
        </div>
      </form>
    </Modal>
  );
}
