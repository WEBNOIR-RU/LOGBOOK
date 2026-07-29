import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { NavItem, User } from "../../types";
import { useScrollLock } from "../../hooks/useScrollLock";
import { Icon } from "../ui/Icon";
import {
  LiquidGlassSwitcher,
  type GlassNavItem,
} from "../ui/LiquidGlassSwitcher";

interface MobileBottomNavProps {
  user: User;
  activeNav: NavItem;
  onNavChange: (item: NavItem) => void;
  /** На главной / в папке рабочей области — центральная кнопка = создать */
  createMode?: boolean;
  onCreateFolder?: () => void;
  onAddFile?: () => void;
  /** Full-screen overlay (AI chat sheet) — dock must not sit above the keyboard */
  hidden?: boolean;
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
        style={{
          paddingBottom: "env(safe-area-inset-bottom, 0px)",
        }}
      >
        <div className="flex justify-center pt-2.5 pb-1">
          <div className="h-1 w-10 rounded-full bg-black/10" aria-hidden="true" />
        </div>
        <h2
          id={titleId}
          className="px-4 pb-2 text-center text-[15px] font-bold text-on-surface"
        >
          Создать
        </h2>
        <div className="flex flex-col gap-1 px-3 pb-4">
          <button
            type="button"
            onClick={() => {
              onClose();
              onCreateFolder();
            }}
            className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3.5 py-3 text-left transition-colors active:bg-surface-container"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface-container text-on-surface">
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

function toGlassNav(activeNav: NavItem): GlassNavItem {
  if (
    activeNav === "calendar" ||
    activeNav === "search" ||
    activeNav === "areas" ||
    activeNav === "folders" ||
    activeNav === "profile"
  ) {
    return activeNav;
  }
  return "areas";
}

export function MobileBottomNav({
  user,
  activeNav,
  onNavChange,
  createMode = false,
  onCreateFolder,
  onAddFile,
  hidden = false,
}: MobileBottomNavProps) {
  const [createOpen, setCreateOpen] = useState(false);
  const prevNavRef = useRef(activeNav);

  useEffect(() => {
    if (!createMode) setCreateOpen(false);
  }, [createMode]);

  useEffect(() => {
    if (hidden) setCreateOpen(false);
  }, [hidden]);

  useEffect(() => {
    prevNavRef.current = activeNav;
  }, [activeNav]);

  const handleChange = (next: GlassNavItem) => {
    if (
      createMode &&
      next === "areas" &&
      prevNavRef.current === "areas" &&
      onCreateFolder &&
      onAddFile
    ) {
      setCreateOpen(true);
      return;
    }
    onNavChange(next);
  };

  if (hidden) {
    return null;
  }

  return (
    <>
      <nav
        aria-label="Основная навигация"
        data-mobile-bottom-nav
        className="safe-x pointer-events-none fixed inset-x-0 bottom-0 z-50 flex justify-center px-3 pt-2 md:hidden"
        style={{
          paddingBottom: "max(0.5rem, env(safe-area-inset-bottom, 0px))",
        }}
      >
        <div className="pointer-events-auto w-full max-w-[360px]">
          <LiquidGlassSwitcher
            value={toGlassNav(activeNav)}
            onChange={handleChange}
            user={user}
            createMode={createMode}
            className="lg-switcher--dock"
          />
        </div>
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
