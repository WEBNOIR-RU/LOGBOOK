import { Icon } from "../ui/Icon";

interface MobileChatFabProps {
  onClick: () => void;
  /** Показать зелёный индикатор (как на макете) */
  showBadge?: boolean;
}

/**
 * Floating chat button above the mobile bottom nav.
 * Visible only below the desktop right panel breakpoint (`lg:hidden`).
 */
export function MobileChatFab({
  onClick,
  showBadge = true,
}: MobileChatFabProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Открыть ИИ-чат"
      className="fixed z-[45] flex h-14 w-14 items-center justify-center rounded-full bg-[#2563eb] text-white shadow-[0_8px_24px_rgba(37,99,235,0.35)] transition-[transform,box-shadow] active:scale-95 lg:hidden"
      style={{
        right: "max(1rem, env(safe-area-inset-right))",
        bottom:
          "calc(5rem + env(safe-area-inset-bottom) + 0.75rem)",
      }}
    >
      <Icon name="chat" className="text-[26px] leading-none" />
      {showBadge && (
        <span
          className="absolute top-1 right-1 h-3 w-3 rounded-full border-2 border-white bg-accent-emerald"
          aria-hidden="true"
        />
      )}
    </button>
  );
}
