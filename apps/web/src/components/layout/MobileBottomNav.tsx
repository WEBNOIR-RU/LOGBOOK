import { useEffect, useId, useState } from "react";
import { createPortal } from "react-dom";
import type { NavItem, User } from "../../types";
import { useScrollLock } from "../../hooks/useScrollLock";
import { Icon } from "../ui/Icon";

interface MobileBottomNavProps {
  user: User;
  activeNav: NavItem;
  onNavChange: (item: NavItem) => void;
  /** На главной / в папке рабочей области — центральная кнопка = создать */
  createMode?: boolean;
  onCreateFolder?: () => void;
  onAddFile?: () => void;
}

const navIconMap: Record<Exclude<NavItem, "profile" | "support">, string> = {
  areas: "grid_view",
  folders: "domain",
  calendar: "calendar_today",
  search: "history",
};

function userInitials(name: string) {
  return name
    .split(/[\s.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function SideNavButton({
  itemId,
  label,
  isActive,
  onSelect,
}: {
  itemId: Exclude<NavItem, "profile" | "support">;
  label: string;
  isActive: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-label={label}
      aria-current={isActive ? "page" : undefined}
      title={label}
      className={`flex h-full min-h-0 flex-1 items-center justify-center transition-colors touch-manipulation ${
        isActive ? "text-primary" : "text-gemini-muted"
      }`}
    >
      <span
        className={`relative flex h-8 w-8 items-center justify-center rounded-full transition-colors ${
          isActive ? "bg-gemini-hover" : ""
        }`}
      >
        <Icon name={navIconMap[itemId]} className="text-[18px]" />
        {itemId === "calendar" && (
          <span className="absolute top-1 right-1 h-1.5 w-1.5 rounded-full bg-blue-500" />
        )}
      </span>
    </button>
  );
}

function CreateActionSheet({
  open,
  onClose,
  onCreateFolder,
  onAddFile,
}: {
  open: boolean;
  onClose: () => void;
  onCreateFolder: () => void;
  onAddFile: () => void;
}) {
  const titleId = useId();
  const [isMounted, setIsMounted] = useState(open);
  const [isActive, setIsActive] = useState(false);

  useScrollLock(isMounted);

  useEffect(() => {
    if (open) {
      setIsMounted(true);
      const frame = window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => setIsActive(true));
      });
      return () => window.cancelAnimationFrame(frame);
    }

    setIsActive(false);
    const timer = window.setTimeout(() => setIsMounted(false), 280);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!isMounted) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [isMounted, onClose]);

  if (!isMounted || typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-[70] md:hidden" role="presentation">
      <button
        type="button"
        aria-label="Закрыть"
        className={`absolute inset-0 bg-gray-900/40 backdrop-blur-[2px] transition-opacity duration-300 ease-gemini ${
          isActive ? "opacity-100" : "opacity-0"
        }`}
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-scroll-lock-exempt
        className={`absolute inset-x-0 bottom-0 rounded-t-2xl border border-border-muted bg-white transition-transform duration-300 ease-gemini ${
          isActive ? "translate-y-0" : "translate-y-full"
        }`}
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <div className="flex justify-center pt-2.5 pb-1">
          <div className="h-1 w-10 rounded-full bg-black/10" aria-hidden="true" />
        </div>
        <h2
          id={titleId}
          className="px-5 pb-2 pt-1 text-[15px] font-bold text-on-surface"
        >
          Создать
        </h2>
        <div className="space-y-1 px-3 pb-4">
          <button
            type="button"
            onClick={() => {
              onClose();
              onCreateFolder();
            }}
            className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3.5 py-3 text-left transition-colors active:bg-surface-container"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-on-primary">
              <Icon name="create_new_folder" className="text-[18px]" />
            </span>
            <span>
              <span className="block text-[15px] font-bold text-on-surface">
                Папка
              </span>
              <span className="block text-[12px] text-on-surface-variant opacity-60">
                Создать новую папку
              </span>
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onAddFile();
            }}
            className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3.5 py-3 text-left transition-colors active:bg-surface-container"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface-container text-on-surface">
              <Icon name="upload" className="text-[18px]" />
            </span>
            <span>
              <span className="block text-[15px] font-bold text-on-surface">
                Загрузить файл
              </span>
              <span className="block text-[12px] text-on-surface-variant opacity-60">
                Добавить файл в область
              </span>
            </span>
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

export function MobileBottomNav({
  user,
  activeNav,
  onNavChange,
  createMode = false,
  onCreateFolder,
  onAddFile,
}: MobileBottomNavProps) {
  const displayName = user.name || user.fullName;
  const initials = userInitials(user.fullName || user.name);
  const isAreasActive = activeNav === "areas";
  const isProfileActive = activeNav === "profile";
  const [createOpen, setCreateOpen] = useState(false);

  useEffect(() => {
    if (!createMode) setCreateOpen(false);
  }, [createMode]);

  const handleCenterClick = () => {
    if (createMode && onCreateFolder && onAddFile) {
      setCreateOpen(true);
      return;
    }
    onNavChange("areas");
  };

  return (
    <>
      <nav
        aria-label="Основная навигация"
        className="safe-x fixed inset-x-0 bottom-0 z-50 flex h-12 items-center border-t border-border-muted bg-white/40 backdrop-blur-xl md:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <SideNavButton
          itemId="calendar"
          label="Календарь"
          isActive={activeNav === "calendar"}
          onSelect={() => onNavChange("calendar")}
        />
        <SideNavButton
          itemId="search"
          label="История"
          isActive={activeNav === "search"}
          onSelect={() => onNavChange("search")}
        />

        <button
          type="button"
          onClick={handleCenterClick}
          aria-label={createMode ? "Создать" : "Рабочая область"}
          title={createMode ? "Создать" : "Рабочая область"}
          aria-current={!createMode && isAreasActive ? "page" : undefined}
          aria-haspopup={createMode ? "dialog" : undefined}
          aria-expanded={createMode ? createOpen : undefined}
          className={`flex h-full min-h-0 flex-[1.15] items-center justify-center transition-colors touch-manipulation ${
            createMode || isAreasActive ? "text-primary" : "text-gemini-muted"
          }`}
        >
          <span
            className={`flex h-9 w-9 items-center justify-center rounded-full border shadow-sm transition-colors ${
              createMode || isAreasActive
                ? "border-primary bg-primary text-on-primary"
                : "border-border-muted bg-white text-on-surface"
            }`}
          >
            <Icon
              name={createMode ? "add" : "grid_view"}
              className="text-[18px]"
            />
          </span>
        </button>

        <SideNavButton
          itemId="folders"
          label="Компания"
          isActive={activeNav === "folders"}
          onSelect={() => onNavChange("folders")}
        />

        <button
          type="button"
          onClick={() => onNavChange("profile")}
          aria-label="Профиль"
          title={displayName}
          aria-current={isProfileActive ? "page" : undefined}
          className={`flex h-full min-h-0 flex-1 items-center justify-center transition-colors touch-manipulation ${
            isProfileActive ? "text-primary" : "text-gemini-muted"
          }`}
        >
          <span
            className={`flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-gradient-to-tr from-purple-500 to-indigo-500 text-white shadow-sm ${
              isProfileActive ? "ring-2 ring-primary/20" : ""
            }`}
          >
            <span className="text-[10px] font-bold">{initials}</span>
          </span>
        </button>
      </nav>

      {onCreateFolder && onAddFile ? (
        <CreateActionSheet
          open={createOpen}
          onClose={() => setCreateOpen(false)}
          onCreateFolder={onCreateFolder}
          onAddFile={onAddFile}
        />
      ) : null}
    </>
  );
}
