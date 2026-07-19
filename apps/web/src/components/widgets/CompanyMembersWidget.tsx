import { useId, useState } from "react";
import type { CompanyMember, CompanyRole } from "../../types";
import { Icon } from "../ui/Icon";
import { Modal } from "../ui/Modal";

const ROLE_LABELS: Record<CompanyRole, string> = {
  admin: "Админ",
  member: "Участник",
  viewer: "Наблюдатель",
};

function memberInitials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function formatMemberCount(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return `${count} сотрудник`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return `${count} сотрудника`;
  }
  return `${count} сотрудников`;
}

interface CompanyMembersWidgetProps {
  members: CompanyMember[];
  pendingInvites?: number;
}

export function CompanyMembersWidget({
  members,
  pendingInvites = 1,
}: CompanyMembersWidgetProps) {
  const [isOpen, setIsOpen] = useState(false);
  const titleId = useId();
  const preview = members.slice(0, 4);
  const extraCount = Math.max(members.length - preview.length, 0);

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="w-full space-y-3 rounded-xl border border-border-muted bg-white p-4 text-left shadow-sm transition-colors hover:bg-surface-panel/60"
        aria-haspopup="dialog"
        aria-expanded={isOpen}
      >
        <div className="flex items-end justify-between gap-2">
          <span className="text-[8px] font-bold uppercase tracking-widest opacity-50">
            Сотрудники
          </span>
          <span className="text-[9px] font-bold">{formatMemberCount(members.length)}</span>
        </div>

        <div className="flex min-h-[72px] items-center justify-between gap-3 rounded-lg bg-surface-panel px-3 py-3">
          <div className="flex items-center">
            {preview.map((member, index) => (
              <div
                key={member.id}
                className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-white bg-gemini-bg text-[12px] font-bold text-gemini-muted shadow-sm"
                style={{ marginLeft: index === 0 ? 0 : -12 }}
                title={member.name}
              >
                {memberInitials(member.name)}
              </div>
            ))}
            {extraCount > 0 && (
              <div
                className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-white bg-surface-container text-[11px] font-bold text-on-surface-variant shadow-sm"
                style={{ marginLeft: -12 }}
              >
                +{extraCount}
              </div>
            )}
          </div>
          <span className="flex items-center gap-1 text-[12px] font-bold text-on-surface">
            Открыть
            <Icon name="chevron_right" className="text-[14px] opacity-50" />
          </span>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <div className="flex items-center justify-between gap-2 rounded-md border border-black/5 bg-surface-panel px-2.5 py-2">
            <p className="text-[9px] font-bold uppercase tracking-wide opacity-40">
              В компании
            </p>
            <p className="text-[15px] font-bold leading-none">{members.length}</p>
          </div>
          <div className="flex items-center justify-between gap-2 rounded-md border border-black/5 bg-surface-panel px-2.5 py-2">
            <p className="text-[9px] font-bold uppercase tracking-wide opacity-40">
              Приглашения
            </p>
            <p className="text-[15px] font-bold leading-none">{pendingInvites}</p>
          </div>
        </div>
      </button>

      <Modal
        open={isOpen}
        onClose={() => setIsOpen(false)}
        labelledBy={titleId}
        panelClassName="max-w-md !p-0"
      >
        <div className="flex items-start justify-between gap-3 border-b border-border-muted px-5 py-4">
          <div>
            <h2 id={titleId} className="text-[15px] font-bold text-on-surface">
              Сотрудники
            </h2>
            <p className="mt-0.5 text-[12px] text-on-surface-variant opacity-60">
              {formatMemberCount(members.length)}
              {pendingInvites > 0
                ? ` · ${pendingInvites} приглашение ожидает ответа`
                : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-container"
            aria-label="Закрыть"
          >
            <Icon name="close" className="text-[14px]" />
          </button>
        </div>

        <ul className="max-h-[360px] overflow-y-auto px-2 py-2">
          {members.map((member) => (
            <li
              key={member.id}
              className="flex items-center gap-3 rounded-xl px-3 py-2.5"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gemini-bg text-[11px] font-bold text-gemini-muted">
                {memberInitials(member.name)}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-bold text-on-surface">
                  {member.name}
                </p>
                <p className="truncate text-[11px] text-on-surface-variant opacity-55">
                  {member.department ?? "Команда"} · {ROLE_LABELS[member.role]}
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-surface-container px-2.5 py-1 text-[10px] font-bold text-on-surface-variant">
                {ROLE_LABELS[member.role]}
              </span>
            </li>
          ))}
        </ul>

        <div className="border-t border-border-muted px-5 py-3">
          <button
            type="button"
            className="flex w-full items-center justify-center gap-1.5 rounded-full bg-primary px-4 py-2.5 text-[12px] font-bold text-on-primary transition-opacity hover:opacity-90"
          >
            <Icon name="person_add" className="text-[14px]" />
            Пригласить сотрудника
          </button>
        </div>
      </Modal>
    </>
  );
}
