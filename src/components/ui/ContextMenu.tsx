import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
} from "react";
import { createPortal } from "react-dom";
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

export function ContextMenu({ open, x, y, items, onClose }: ContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ left: x, top: y });
  const [openSubmenuId, setOpenSubmenuId] = useState<string | null>(null);

  useLayoutEffect(() => {
    if (!open || !menuRef.current) return;

    const rect = menuRef.current.getBoundingClientRect();
    const padding = 8;
    const left = Math.min(x, window.innerWidth - rect.width - padding);
    const top = Math.min(y, window.innerHeight - rect.height - padding);

    setPosition({
      left: Math.max(padding, left),
      top: Math.max(padding, top),
    });
  }, [open, x, y, items]);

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

    const handleScroll = () => onClose();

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
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;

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

  return createPortal(
    <div
      ref={menuRef}
      role="menu"
      className="fixed z-[160] min-w-[200px] rounded-xl border border-black/8 bg-white py-1.5 shadow-xl shadow-black/10"
      style={{ left: position.left, top: position.top, minWidth: MENU_MIN_WIDTH }}
      onContextMenu={(event) => event.preventDefault()}
    >
      {items.map((item) => (
        <div key={item.id} className="relative">
          {item.separatorBefore ? (
            <div className="my-1.5 h-px bg-gray-100" role="separator" />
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
            className={`flex w-full items-center gap-2.5 px-3 py-2 text-left text-[13px] transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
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
              <Icon name="chevron_right" className="text-[12px] text-gray-400" />
            ) : null}
          </button>

          {item.children?.length && openSubmenuId === item.id ? (
            <div
              role="menu"
              className="absolute left-full top-0 z-[161] ml-1 min-w-[180px] rounded-xl border border-black/8 bg-white py-1.5 shadow-xl shadow-black/10"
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
                  className={`flex w-full items-center gap-2.5 px-3 py-2 text-left text-[13px] transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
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
                </button>
              ))}
            </div>
          ) : null}
        </div>
      ))}
    </div>,
    document.body,
  );
}
