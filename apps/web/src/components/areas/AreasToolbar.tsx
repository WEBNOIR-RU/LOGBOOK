import { useEffect, useId, useRef, useState } from "react";
import { formatMemberCount, getMemberInitials } from "../../lib/archive";
import type { Area, FolderMember } from "../../types";
import { Icon } from "../ui/Icon";

interface AreasToolbarProps {
  selectedArea: Area | null;
  folderFilter?: "all" | "shared";
  onFolderFilterChange?: (filter: "all" | "shared") => void;
  onCreateFolder: () => void;
  onAddFile: () => void;
  onAddFromHome?: () => void;
  onShareFolder?: () => void;
  onRemoveMember?: (memberId: string) => void;
  onDeleteFolder: () => void;
  onClearSelection: () => void;
}

function MemberAvatar({ member }: { member: FolderMember }) {
  const initials = getMemberInitials(member.name);

  if (member.avatarUrl) {
    return (
      <img
        src={member.avatarUrl}
        alt=""
        className="h-8 w-8 shrink-0 rounded-full object-cover"
      />
    );
  }

  return (
    <div
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gemini-bg text-[10px] font-bold text-gemini-muted"
      aria-hidden="true"
    >
      {initials || "?"}
    </div>
  );
}

function MembersPopover({
  area,
  open,
  onToggle,
  onClose,
  onRemoveMember,
}: {
  area: Area;
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
  onRemoveMember?: (memberId: string) => void;
}) {
  const panelId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const members = area.members ?? [];
  const canManageMembers =
    area.origin !== "invited" && typeof onRemoveMember === "function";
  const sharedMeta = formatMemberCount(
    area.memberCount ?? (members.length > 0 ? members.length : 1),
  );
  const label =
    area.origin === "invited" && area.ownerName
      ? `${area.ownerName} · ${sharedMeta}`
      : sharedMeta;

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        onClose();
      }
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={panelId}
        title="Участники папки"
        className="flex h-8 items-center gap-1.5 rounded-full border border-primary/20 bg-primary/5 px-2.5 text-on-surface transition-colors hover:bg-primary/10 min-[1920px]:h-9 min-[1920px]:px-3"
      >
        <Icon name="people" className="text-[14px]" />
        <span className="text-[10px] font-bold min-[1920px]:text-[11px]">{label}</span>
        <Icon
          name={open ? "expand_less" : "expand_more"}
          className="text-[12px] opacity-60"
        />
      </button>

      {open && (
        <div
          id={panelId}
          role="dialog"
          aria-label={`Участники «${area.title}»`}
          className="absolute left-0 top-[calc(100%+6px)] z-40 w-[260px] overflow-hidden rounded-xl border border-border-muted bg-white shadow-lg"
        >
          <div className="border-b border-border-muted px-3 py-2">
            <p className="text-[11px] font-bold text-on-surface">Участники</p>
            <p className="text-[10px] text-on-surface-variant opacity-60">
              {sharedMeta}
            </p>
          </div>

          {members.length > 0 ? (
            <ul className="max-h-[220px] overflow-y-auto py-1">
              {members.map((member) => {
                const canRemove =
                  canManageMembers && member.role !== "owner";

                return (
                  <li
                    key={member.id}
                    className="flex items-center gap-2.5 px-3 py-2"
                  >
                    <MemberAvatar member={member} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12px] font-bold text-on-surface">
                        {member.name}
                      </p>
                      <p className="truncate text-[10px] text-on-surface-variant opacity-55">
                        {member.role === "owner" ? "Владелец" : "Участник"}
                      </p>
                    </div>
                    {canRemove && (
                      <button
                        type="button"
                        onClick={() => onRemoveMember?.(member.id)}
                        title={`Удалить ${member.name}`}
                        aria-label={`Удалить участника ${member.name}`}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-error-container/50 hover:text-on-error-container"
                      >
                        <Icon name="close" className="text-[12px]" />
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="px-3 py-4 text-[11px] text-on-surface-variant opacity-60">
              Список участников пока пуст
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export function AreasToolbar({
  selectedArea,
  folderFilter = "all",
  onFolderFilterChange,
  onCreateFolder,
  onAddFile,
  onAddFromHome,
  onShareFolder,
  onRemoveMember,
  onDeleteFolder,
  onClearSelection,
}: AreasToolbarProps) {
  const [membersOpen, setMembersOpen] = useState(false);

  useEffect(() => {
    setMembersOpen(false);
  }, [selectedArea?.id]);

  return (
    <div className="flex flex-wrap items-center justify-end gap-1.5 pt-1.5 min-[1920px]:gap-2">
      {selectedArea && (
        <button
          type="button"
          onClick={onClearSelection}
          className="mr-auto flex h-8 items-center gap-1.5 rounded-full border border-border-muted bg-white px-2.5 transition-colors hover:bg-surface-container min-[1920px]:h-9 min-[1920px]:px-3"
          aria-label="На главную"
          title="На главную"
        >
          <Icon name="arrow_back" className="text-[16px] min-[1920px]:text-[18px]" />
          <span className="text-[10px] font-bold min-[1920px]:text-[12px]">Главная</span>
        </button>
      )}

      {!selectedArea && folderFilter === "shared" && onFolderFilterChange && (
        <div className="mr-auto flex h-8 items-center gap-1.5 rounded-full border border-primary/25 bg-primary/5 px-2.5 min-[1920px]:h-9 min-[1920px]:px-3">
          <Icon name="people" className="text-[14px]" />
          <span className="text-[10px] font-bold min-[1920px]:text-[12px]">Общие папки</span>
          <button
            type="button"
            onClick={() => onFolderFilterChange("all")}
            className="ml-0.5 flex h-5 w-5 items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-black/5"
            aria-label="Показать все папки"
            title="Сбросить фильтр"
          >
            <Icon name="close" className="text-[10px]" />
          </button>
        </div>
      )}

      {selectedArea && (
        <div className="flex items-center gap-1.5">
          {selectedArea.visibility === "shared" && (
            <MembersPopover
              area={selectedArea}
              open={membersOpen}
              onToggle={() => setMembersOpen((current) => !current)}
              onClose={() => setMembersOpen(false)}
              onRemoveMember={onRemoveMember}
            />
          )}
          {onShareFolder && (
            <button
              type="button"
              onClick={onShareFolder}
              title={`Поделиться «${selectedArea.title}»`}
              className="flex h-8 items-center gap-1 rounded-full border border-border-muted bg-white px-2.5 text-[10px] font-bold transition-colors hover:bg-surface-container min-[1920px]:h-9 min-[1920px]:px-3 min-[1920px]:text-[11px]"
            >
              <Icon name="share" className="text-[14px]" />
              Поделиться
            </button>
          )}
        </div>
      )}

      <button
        type="button"
        onClick={onCreateFolder}
        className="hidden items-center gap-1 rounded-full bg-primary px-3 py-1.5 text-[10px] font-bold text-on-primary transition-opacity hover:opacity-90 md:flex min-[1920px]:px-3.5 min-[1920px]:py-2 min-[1920px]:text-[12px]"
      >
        <Icon name="create_new_folder" className="text-[14px] min-[1920px]:text-[16px]" />
        Папка
      </button>

      {selectedArea && onAddFromHome && (
        <button
          type="button"
          onClick={onAddFromHome}
          title={`Добавить файл с главной в «${selectedArea.title}»`}
          className="hidden items-center gap-1 rounded-full border border-border-muted bg-white px-3 py-1.5 text-[10px] font-bold transition-colors hover:bg-surface-container md:flex min-[1920px]:px-3.5 min-[1920px]:py-2 min-[1920px]:text-[12px]"
          >
            <Icon name="note_add" className="text-[14px] min-[1920px]:text-[16px]" />
            Добавить файл
          </button>
      )}

      <button
        type="button"
        onClick={onAddFile}
        title={
          selectedArea
            ? `Загрузить файл в «${selectedArea.title}»`
            : "Загрузить файл на главную"
        }
        className="hidden items-center gap-1 rounded-full border border-border-muted bg-white px-3 py-1.5 text-[10px] font-bold transition-colors hover:bg-surface-container md:flex min-[1920px]:px-3.5 min-[1920px]:py-2 min-[1920px]:text-[12px]"
      >
        <Icon name="upload" className="text-[14px] min-[1920px]:text-[16px]" />
        Загрузить файл
      </button>

      {selectedArea && (
        <button
          type="button"
          onClick={onDeleteFolder}
          aria-label={`Удалить папку «${selectedArea.title}»`}
          title="Удалить папку"
          className="flex h-[29px] w-[29px] items-center justify-center rounded-full border border-error/20 bg-error-container/40 text-on-error-container transition-colors hover:bg-error-container/70"
        >
          <Icon name="delete" className="text-[14px]" />
        </button>
      )}
    </div>
  );
}
