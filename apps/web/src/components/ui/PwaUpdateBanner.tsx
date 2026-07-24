import { Icon } from "./Icon";
import { LiquidGlass } from "./LiquidGlass";

interface PwaUpdateBannerProps {
  onUpdate: () => void;
  onDismiss: () => void;
}

export function PwaUpdateBanner({ onUpdate, onDismiss }: PwaUpdateBannerProps) {
  return (
    <div className="safe-x pointer-events-none fixed inset-x-0 bottom-[calc(var(--mobile-dock-clearance)+0.5rem)] z-[230] flex justify-center px-3 md:bottom-4">
      <div className="pointer-events-auto max-w-md">
        <LiquidGlass compact innerClassName="px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-on-primary">
              <Icon name="progress_activity" className="text-[15px]" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-bold text-on-surface">
                Доступна новая версия
              </p>
              <p className="text-[11px] text-on-surface-variant opacity-70">
                Обновите приложение, чтобы подтянуть последние изменения
              </p>
            </div>
            <button
              type="button"
              onClick={() => void onUpdate()}
              className="shrink-0 rounded-full bg-primary px-3 py-1.5 text-[11px] font-bold text-on-primary transition-opacity hover:opacity-90"
            >
              Обновить
            </button>
            <button
              type="button"
              onClick={onDismiss}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-black/5"
              aria-label="Закрыть"
            >
              <Icon name="close" className="text-[16px]" />
            </button>
          </div>
        </LiquidGlass>
      </div>
    </div>
  );
}
