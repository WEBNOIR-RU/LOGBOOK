import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { formatMemberCount, getMemberInitials } from "../../lib/archive";
import { useIsMobileViewport } from "../../hooks/useIsMobileViewport";
import { useScrollLock } from "../../hooks/useScrollLock";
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
  onEditFolder?: () => void;
  onTogglePinFolder?: () => void;
  onDeleteFolder: () => void;
  onLeaveFolder?: () => void;
  onClearSelection: () => void;
}

function MemberAvatar({ member }: { member: FolderMember }) {
  const initials = getMemberInitials(member.name);
  const [failed, setFailed] = useState(false);
  const avatarUrl = member.avatarUrl?.trim() ?? "";

  useEffect(() => {
    setFailed(false);
  }, [avatarUrl]);

  if (avatarUrl && !failed) {
    return (
      <img
        src={avatarUrl}
        alt=""
        className="h-8 w-8 shrink-0 rounded-full object-cover"
        onError={() => setFailed(true)}
        decoding="async"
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
  const titleId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const isMobile = useIsMobileViewport();
  const members = area.members ?? [];
  const canManageMembers =
    area.origin !== "invited" && typeof onRemoveMember === "function";
  const sharedMeta = formatMemberCount(
    area.memberCount ?? (members.length > 0 ? members.length : 1),
  );
  const label = sharedMeta;

  useScrollLock(open && isMobile);

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (event: MouseEvent | PointerEvent) => {
      const target = event.target as Node;
      if (rootRef.current?.contains(target)) return;
      if (sheetRef.current?.contains(target)) return;
      onClose();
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

  const memberList =
    members.length > 0 ? (
      <ul className={isMobile ? "space-y-0.5 px-2 pb-2" : "max-h-[220px] overflow-y-auto py-1"}>
        {members.map((member) => {
          const canRemove = canManageMembers && member.role !== "owner";

          return (
            <li
              key={member.id}
              className={`flex items-center gap-2.5 ${
                isMobile ? "min-h-12 rounded-xl px-3 py-2.5" : "px-3 py-2"
              }`}
            >
              <MemberAvatar member={member} />
              <div className="min-w-0 flex-1">
                <p
                  className={`truncate font-bold text-on-surface ${
                    isMobile ? "text-[14px]" : "text-[12px]"
                  }`}
                >
                  {member.name}
                </p>
                <p
                  className={`truncate text-on-surface-variant opacity-55 ${
                    isMobile ? "text-[12px]" : "text-[10px]"
                  }`}
                >
                  {member.role === "owner" ? "Владелец" : "Участник"}
                </p>
              </div>
              {canRemove && (
                <button
                  type="button"
                  onClick={() => onRemoveMember?.(member.id)}
                  title={`Удалить ${member.name}`}
                  aria-label={`Удалить участника ${member.name}`}
                  className={`flex shrink-0 items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-error-container/50 hover:text-on-error-container ${
                    isMobile ? "h-10 w-10" : "h-7 w-7"
                  }`}
                >
                  <Icon name="close" className={isMobile ? "text-[16px]" : "text-[12px]"} />
                </button>
              )}
            </li>
          );
        })}
      </ul>
    ) : (
      <p
        className={`text-on-surface-variant opacity-60 ${
          isMobile ? "px-5 py-8 text-center text-[13px]" : "px-3 py-4 text-[11px]"
        }`}
      >
        Список участников пока пуст
      </p>
    );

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

      {open &&
        isMobile &&
        typeof document !== "undefined" &&
        createPortal(
          <div className="fixed inset-0 z-[160] md:hidden" role="presentation">
            <button
              type="button"
              aria-label="Закрыть список участников"
              className="absolute inset-0 bg-gray-900/40 backdrop-blur-[2px]"
              onClick={onClose}
            />
            <div
              ref={sheetRef}
              id={panelId}
              role="dialog"
              aria-modal="true"
              aria-labelledby={titleId}
              data-scroll-lock-exempt
              className="absolute inset-x-0 top-0 flex max-h-[min(78svh,640px)] flex-col overflow-hidden rounded-b-3xl border border-border-muted bg-white shadow-[0_12px_40px_rgba(0,0,0,0.12)]"
              style={{ paddingTop: "env(safe-area-inset-top)" }}
            >
              <div className="flex items-center justify-between gap-3 border-b border-border-muted px-5 pb-3 pt-3">
                <div className="min-w-0">
                  <h2
                    id={titleId}
                    className="truncate text-[16px] font-bold text-on-surface"
                  >
                    Участники
                  </h2>
                  <p className="truncate text-[12px] text-on-surface-variant opacity-60">
                    {area.title} · {sharedMeta}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-container"
                  aria-label="Закрыть"
                >
                  <Icon name="close" className="text-[18px]" />
                </button>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                {memberList}
              </div>

              <div className="flex justify-center pb-2.5 pt-1">
                <div
                  className="h-1 w-10 rounded-full bg-black/10"
                  aria-hidden="true"
                />
              </div>
            </div>
          </div>,
          document.body,
        )}

      {open && !isMobile && (
        <div
          id={panelId}
          role="dialog"
          aria-label={`Участники «${area.title}»`}
          className="absolute right-0 top-[calc(100%+6px)] z-40 w-[min(260px,calc(100vw-1.5rem))] overflow-hidden rounded-xl border border-border-muted bg-white shadow-lg"
        >
          <div className="border-b border-border-muted px-3 py-2">
            <p className="text-[11px] font-bold text-on-surface">Участники</p>
            <p className="text-[10px] text-on-surface-variant opacity-60">
              {sharedMeta}
            </p>
          </div>
          {memberList}
        </div>
      )}
    </div>
  );
}

interface FolderActionItem {
  id: string;
  label: string;
  icon: string;
  danger?: boolean;
  onSelect: () => void;
}

function FolderOverflowMenu({
  areaTitle,
  open,
  onToggle,
  onClose,
  items,
}: {
  areaTitle: string;
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
  items: FolderActionItem[];
}) {
  const panelId = useId();
  const titleId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);

  useScrollLock(open);

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (event: MouseEvent | PointerEvent) => {
      const target = event.target as Node;
      if (rootRef.current?.contains(target)) return;
      if (sheetRef.current?.contains(target)) return;
      onClose();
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

  if (items.length === 0) return null;

  return (
    <div ref={rootRef} className="relative md:hidden">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={`Действия с папкой «${areaTitle}»`}
        title="Ещё"
        className="flex h-8 w-8 items-center justify-center rounded-full border border-border-muted bg-white text-on-surface transition-colors hover:bg-surface-container"
      >
        <Icon name="more_vert" className="text-[16px]" />
      </button>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div className="fixed inset-0 z-[160] md:hidden" role="presentation">
            <button
              type="button"
              aria-label="Закрыть меню"
              className="absolute inset-0 bg-gray-900/40 backdrop-blur-[2px]"
              onClick={onClose}
            />
            <div
              ref={sheetRef}
              id={panelId}
              role="dialog"
              aria-modal="true"
              aria-labelledby={titleId}
              data-scroll-lock-exempt
              className="absolute inset-x-0 top-0 flex max-h-[min(78svh,640px)] flex-col overflow-hidden rounded-b-3xl border border-border-muted bg-white shadow-[0_12px_40px_rgba(0,0,0,0.12)]"
              style={{ paddingTop: "env(safe-area-inset-top)" }}
            >
              <div className="flex items-center justify-between gap-3 border-b border-border-muted px-5 pb-3 pt-3">
                <div className="min-w-0">
                  <h2
                    id={titleId}
                    className="truncate text-[16px] font-bold text-on-surface"
                  >
                    Действия
                  </h2>
                  <p className="truncate text-[12px] text-on-surface-variant opacity-60">
                    {areaTitle}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-container"
                  aria-label="Закрыть"
                >
                  <Icon name="close" className="text-[18px]" />
                </button>
              </div>

              <div className="min-h-0 flex-1 space-y-0.5 overflow-y-auto overscroll-contain px-2 py-2">
                {items.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      item.onSelect();
                      onClose();
                    }}
                    className={`flex min-h-12 w-full items-center gap-3 rounded-xl px-3.5 py-3 text-left text-[15px] font-medium transition-colors active:bg-surface-container ${
                      item.danger
                        ? "text-red-600 active:bg-red-50"
                        : "text-on-surface"
                    }`}
                  >
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                        item.danger
                          ? "bg-red-50 text-red-600"
                          : "bg-surface-container text-on-surface-variant"
                      }`}
                    >
                      <Icon name={item.icon} className="text-[16px]" />
                    </span>
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="flex justify-center pb-2.5 pt-1">
                <div
                  className="h-1 w-10 rounded-full bg-black/10"
                  aria-hidden="true"
                />
              </div>
            </div>
          </div>,
          document.body,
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
  onEditFolder,
  onTogglePinFolder,
  onDeleteFolder,
  onLeaveFolder,
  onClearSelection,
}: AreasToolbarProps) {
  const [membersOpen, setMembersOpen] = useState(false);
  const [overflowOpen, setOverflowOpen] = useState(false);

  useEffect(() => {
    setMembersOpen(false);
    setOverflowOpen(false);
  }, [selectedArea?.id]);

  const overflowItems: FolderActionItem[] = [];
  if (selectedArea) {
    const isInvited = selectedArea.origin === "invited";
    const isSharedOwner =
      selectedArea.visibility === "shared" &&
      selectedArea.origin !== "invited";
    if (onEditFolder && !isInvited) {
      overflowItems.push({
        id: "edit",
        label: "Редактировать",
        icon: "pencil",
        onSelect: onEditFolder,
      });
    }
    if (onTogglePinFolder) {
      overflowItems.push({
        id: "pin",
        label: selectedArea.pinned ? "Открепить" : "Закрепить",
        icon: selectedArea.pinned ? "pin_fill" : "pin",
        onSelect: onTogglePinFolder,
      });
    }
    overflowItems.push({
      id: "upload",
      label: "Загрузить файл",
      icon: "upload",
      onSelect: onAddFile,
    });
    if (onAddFromHome && !isInvited) {
      overflowItems.push({
        id: "add-from-home",
        label: "Добавить файл",
        icon: "note_add",
        onSelect: onAddFromHome,
      });
    }
    if (onLeaveFolder) {
      overflowItems.push({
        id: "leave",
        label: "Покинуть",
        icon: "box_arrow_right",
        onSelect: onLeaveFolder,
      });
    }
    overflowItems.push({
      id: "delete",
      label: isInvited
        ? "Покинуть"
        : isSharedOwner
          ? "Удалить для всех"
          : "Удалить",
      icon: "delete",
      danger: true,
      onSelect: onDeleteFolder,
    });
  }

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
              onToggle={() => {
                setOverflowOpen(false);
                setMembersOpen((current) => !current);
              }}
              onClose={() => setMembersOpen(false)}
              onRemoveMember={onRemoveMember}
            />
          )}
          {onShareFolder && selectedArea.origin !== "invited" && (
            <button
              type="button"
              onClick={onShareFolder}
              title={`Поделиться «${selectedArea.title}»`}
              aria-label={`Поделиться «${selectedArea.title}»`}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-border-muted bg-white text-on-surface transition-colors hover:bg-surface-container md:h-8 md:w-auto md:gap-1 md:px-2.5 md:text-[10px] md:font-bold min-[1920px]:md:h-9 min-[1920px]:md:px-3 min-[1920px]:md:text-[11px]"
            >
              <Icon name="share" className="text-[14px]" />
              <span className="hidden md:inline">Поделиться</span>
            </button>
          )}
          {onEditFolder && selectedArea.origin !== "invited" && (
            <button
              type="button"
              onClick={onEditFolder}
              title={`Редактировать «${selectedArea.title}»`}
              aria-label={`Редактировать «${selectedArea.title}»`}
              className="hidden h-8 w-8 items-center justify-center rounded-full border border-border-muted bg-white text-on-surface transition-colors hover:bg-surface-container md:flex md:h-8 md:w-auto md:gap-1 md:px-2.5 md:text-[10px] md:font-bold min-[1920px]:md:h-9 min-[1920px]:md:px-3 min-[1920px]:md:text-[11px]"
            >
              <Icon name="pencil" className="text-[14px]" />
              <span className="hidden md:inline">Редактировать</span>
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

      {selectedArea && onAddFromHome && selectedArea.origin !== "invited" && (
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
        <>
          <FolderOverflowMenu
            areaTitle={selectedArea.title}
            open={overflowOpen}
            onToggle={() => {
              setMembersOpen(false);
              setOverflowOpen((current) => !current);
            }}
            onClose={() => setOverflowOpen(false)}
            items={overflowItems}
          />
          <button
            type="button"
            onClick={onDeleteFolder}
            aria-label={
              selectedArea.origin === "invited"
                ? `Покинуть папку «${selectedArea.title}»`
                : `Удалить папку «${selectedArea.title}»`
            }
            title={
              selectedArea.origin === "invited"
                ? "Покинуть папку"
                : "Удалить папку"
            }
            className="hidden h-[29px] w-[29px] items-center justify-center rounded-full border border-error/20 bg-error-container/40 text-on-error-container transition-colors hover:bg-error-container/70 md:flex"
          >
            <Icon name="delete" className="text-[14px]" />
          </button>
        </>
      )}
    </div>
  );
}
