import type { Breadcrumb } from "../../types";
import { Icon } from "../ui/Icon";

interface HeaderProps {
  breadcrumb: Breadcrumb;
  onNavigateRoot?: () => void;
}

export function Header({
  breadcrumb,
  onNavigateRoot,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-40 flex h-[35px] w-full shrink-0 items-center justify-between border-b border-border-muted bg-white/40 px-4 backdrop-blur-lg min-[1920px]:h-10">
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onNavigateRoot}
          className={`rounded-md px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-widest transition-all min-[1920px]:text-[11px] ${
            onNavigateRoot
              ? "cursor-pointer text-on-surface-variant opacity-40 hover:text-primary hover:opacity-100"
              : "text-on-surface-variant opacity-40"
          }`}
          title={onNavigateRoot ? "На главную" : undefined}
        >
          {breadcrumb.parent}
        </button>
        <span className="text-[9px] font-bold uppercase tracking-widest text-on-surface-variant opacity-30 min-[1920px]:text-[11px]">
          /
        </span>
        <span className="text-[9px] font-bold uppercase tracking-widest text-primary min-[1920px]:text-[11px]">
          {breadcrumb.current}
        </span>
      </div>
      <div className="flex items-center">
        <button
          type="button"
          className="rounded-full p-1 transition-colors hover:bg-black/5"
          aria-label="Уведомления"
        >
          <Icon name="notifications" className="text-[16px]" />
        </button>
      </div>
    </header>
  );
}
