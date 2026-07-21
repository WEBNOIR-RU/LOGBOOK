import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
} from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { useScrollLock } from "../../hooks/useScrollLock";
import { Icon } from "./Icon";

export interface ContextMenuAction {
  id: string;
  label: string;
  icon?: string;
  danger?: boolean;
  disabled?: boolean;
  separatorBefore?: boolean;
  children?: ContextMenuAction[];
  onSelect?: () => void;
}

interface ContextMenuProps {
  open: boolean;
  x: number;
  y: number;
  items: ContextMenuAction[];
  onClose: () => void;
}

const MENU_MIN_WIDTH = 200;

const MENU_TRANSITION = {
  type: "spring" as const,
  stiffness: 520,
  damping: 36,
  mass: 0.7,
};

const ITEM_TRANSITION = {
  type: "spring" as const,
  stiffness: 480,
  damping: 32,
};

function useIsMobileMenu() {
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(max-width: 767px)").matches
      : false,
  );

  useEffect(() => {
    const media = window.matchMedia("(max-width: 767px)");
    const onChange = () => setIsMobile(media.matches);
    onChange();
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  return isMobile;
}

export function ContextMenu({ open, x, y, items, onClose }: ContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ left: x, top: y });
  const [openSubmenuId, setOpenSubmenuId] = useState<string | null>(null);
  const isMobile = useIsMobileMenu();

  useScrollLock(open);

  useLayoutEffect(() => {
    if (!open || !menuRef.current || isMobile) return;

    const rect = menuRef.current.getBoundingClientRect();
    const padding = 8;
    const left = Math.min(x, window.innerWidth - rect.width - padding);
    const top = Math.min(y, window.innerHeight - rect.height - padding);

    setPosition({
      left: Math.max(padding, left),
      top: Math.max(padding, top),
    });
  }, [open, x, y, items, isMobile]);

  useEffect(() => {
    if (!open) {
      setOpenSubmenuId(null);
      return;
    }

    const handlePointerDown = (event: PointerEvent) => {
      if (menuRef.current?.contains(event.target as Node)) return;
      onClose();
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };

    const handleScroll = () => {
      if (!isMobile) onClose();
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", onClose);
    window.addEventListener("scroll", handleScroll, true);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", onClose);
      window.removeEventListener("scroll", handleScroll, true);
    };
  }, [open, onClose, isMobile]);

  if (typeof document === "undefined") return null;

  const handleItemClick = (
    event: ReactMouseEvent,
    item: ContextMenuAction,
  ) => {
    event.preventDefault();
    event.stopPropagation();
    if (item.disabled) return;

    if (item.children?.length) {
      setOpenSubmenuId((current) => (current === item.id ? null : item.id));
      return;
    }

    item.onSelect?.();
    onClose();
  };

  const itemShellClass =
    "rounded-lg bg-white shadow-[0_2px_3px_-1px_rgba(0,0,0,0.08)]";

  if (isMobile) {
    return createPortal(
      <AnimatePresence>
        {open ? (
          <div className="fixed inset-0 z-[160]" role="presentation">
            <motion.button
              type="button"
              aria-label="Закрыть меню"
              className="absolute inset-0 bg-gray-900/40 backdrop-blur-[2px]"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={onClose}
            />
            <motion.div
              ref={menuRef}
              role="menu"
              aria-label="Действия"
              data-scroll-lock-exempt
              className="absolute inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto overscroll-contain rounded-t-2xl border border-border-muted bg-white"
              style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
              onContextMenu={(event) => event.preventDefault()}
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", stiffness: 420, damping: 38 }}
            >
              <div className="flex justify-center pt-2.5 pb-1">
                <div
                  className="h-1 w-10 rounded-full bg-black/10"
                  aria-hidden="true"
                />
              </div>

              <div className="space-y-1 px-3 pb-3 pt-1">
                {items.map((item) => (
                  <div key={item.id}>
                    {item.separatorBefore ? (
                      <div
                        className="my-2 h-px bg-black/[0.06]"
                        role="separator"
                      />
                    ) : null}

                    <button
                      type="button"
                      role="menuitem"
                      disabled={item.disabled}
                      onClick={(event) => handleItemClick(event, item)}
                      className={`flex min-h-12 w-full items-center gap-3 rounded-xl px-3.5 py-3 text-left text-[15px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                        item.danger
                          ? "text-red-600 active:bg-red-50"
                          : "text-on-surface active:bg-surface-container"
                      }`}
                    >
                      {item.icon ? (
                        <span
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                            item.danger
                              ? "bg-red-50 text-red-500"
                              : "bg-surface-container text-on-surface-variant"
                          }`}
                        >
                          <Icon name={item.icon} className="text-[16px]" />
                        </span>
                      ) : null}
                      <span className="flex-1 truncate">{item.label}</span>
                      {item.children?.length ? (
                        <Icon
                          name={
                            openSubmenuId === item.id
                              ? "expand_less"
                              : "expand_more"
                          }
                          className="text-[16px] text-on-surface-variant opacity-50"
                        />
                      ) : null}
                    </button>

                    <AnimatePresence>
                      {item.children?.length && openSubmenuId === item.id ? (
                        <motion.div
                          key={`${item.id}-submenu`}
                          role="menu"
                          className="mb-1 ml-3 space-y-0.5 border-l-2 border-border-muted pl-3"
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: "auto" }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={{ duration: 0.2 }}
                        >
                          {item.children.map((child) => (
                            <button
                              key={child.id}
                              type="button"
                              role="menuitem"
                              disabled={child.disabled}
                              onClick={(event) => {
                                event.preventDefault();
                                event.stopPropagation();
                                if (child.disabled) return;
                                child.onSelect?.();
                                onClose();
                              }}
                              className={`flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[14px] transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                                child.danger
                                  ? "text-red-600 active:bg-red-50"
                                  : "text-on-surface active:bg-surface-container"
                              }`}
                            >
                              {child.icon ? (
                                <Icon
                                  name={child.icon}
                                  className={`text-[15px] ${
                                    child.danger
                                      ? "text-red-500"
                                      : "text-on-surface-variant"
                                  }`}
                                />
                              ) : null}
                              <span className="truncate">{child.label}</span>
                            </button>
                          ))}
                        </motion.div>
                      ) : null}
                    </AnimatePresence>
                  </div>
                ))}
              </div>
            </motion.div>
          </div>
        ) : null}
      </AnimatePresence>,
      document.body,
    );
  }

  return createPortal(
    <AnimatePresence>
      {open ? (
        <motion.div
          key="context-menu"
          ref={menuRef}
          role="menu"
          className="fixed z-[160] min-w-[200px] space-y-1 rounded-xl border border-black/8 bg-white p-1.5 shadow-xl shadow-black/10 origin-top-left"
          style={{
            left: position.left,
            top: position.top,
            minWidth: MENU_MIN_WIDTH,
          }}
          onContextMenu={(event) => event.preventDefault()}
          initial={{ opacity: 0, scale: 0.94, y: -6 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: -4 }}
          transition={MENU_TRANSITION}
        >
          {items.map((item, index) => (
            <motion.div
              key={item.id}
              className="relative"
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ ...ITEM_TRANSITION, delay: index * 0.028 }}
            >
              {item.separatorBefore ? (
                <div className="my-1 h-px bg-black/[0.06]" role="separator" />
              ) : null}

              <button
                type="button"
                role="menuitem"
                disabled={item.disabled}
                onClick={(event) => handleItemClick(event, item)}
                onMouseEnter={() => {
                  if (item.children?.length) setOpenSubmenuId(item.id);
                  else setOpenSubmenuId(null);
                }}
                className={`flex w-full items-center gap-2.5 px-3 py-2 text-left text-[13px] transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${itemShellClass} ${
                  item.danger
                    ? "text-red-600 hover:bg-red-50"
                    : "text-gray-800 hover:bg-gray-50"
                }`}
              >
                {item.icon ? (
                  <Icon
                    name={item.icon}
                    className={`text-[14px] ${item.danger ? "text-red-500" : "text-gray-500"}`}
                  />
                ) : (
                  <span className="w-[14px]" />
                )}
                <span className="flex-1 truncate">{item.label}</span>
                {item.children?.length ? (
                  <Icon
                    name="chevron_right"
                    className="text-[12px] text-gray-400"
                  />
                ) : null}
              </button>

              <AnimatePresence>
                {item.children?.length && openSubmenuId === item.id ? (
                  <motion.div
                    key={`${item.id}-submenu`}
                    role="menu"
                    className="absolute left-full top-0 z-[161] ml-1 min-w-[180px] space-y-1 rounded-xl border border-black/8 bg-white p-1.5 shadow-xl shadow-black/10 origin-top-left"
                    initial={{ opacity: 0, x: -8, scale: 0.96 }}
                    animate={{ opacity: 1, x: 0, scale: 1 }}
                    exit={{ opacity: 0, x: -6, scale: 0.97 }}
                    transition={MENU_TRANSITION}
                  >
                    {item.children.map((child, childIndex) => (
                      <motion.button
                        key={child.id}
                        type="button"
                        role="menuitem"
                        disabled={child.disabled}
                        initial={{ opacity: 0, x: -4 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{
                          ...ITEM_TRANSITION,
                          delay: childIndex * 0.024,
                        }}
                        onClick={(event) => {
                          event.preventDefault();
                          event.stopPropagation();
                          if (child.disabled) return;
                          child.onSelect?.();
                          onClose();
                        }}
                        className={`flex w-full items-center gap-2.5 px-3 py-2 text-left text-[13px] transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${itemShellClass} ${
                          child.danger
                            ? "text-red-600 hover:bg-red-50"
                            : "text-gray-800 hover:bg-gray-50"
                        }`}
                      >
                        {child.icon ? (
                          <Icon
                            name={child.icon}
                            className={`text-[14px] ${child.danger ? "text-red-500" : "text-gray-500"}`}
                          />
                        ) : null}
                        <span className="truncate">{child.label}</span>
                      </motion.button>
                    ))}
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </motion.div>
          ))}
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}
