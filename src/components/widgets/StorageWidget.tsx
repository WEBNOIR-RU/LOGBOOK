import type { StorageStats } from "../../types";

interface StorageWidgetProps {
  stats: StorageStats;
}

function formatNumber(value: number) {
  return value.toLocaleString("ru-RU");
}

export function StorageWidget({ stats }: StorageWidgetProps) {
  const usagePercent = Math.round((stats.usedGb / stats.totalGb) * 100);

  return (
    <div className="space-y-3 rounded-xl border border-border-muted bg-white p-4 shadow-sm">
      <div>
        <div className="mb-1.5 flex items-end justify-between">
          <span className="text-[8px] font-bold uppercase tracking-widest opacity-50">
            ХРАНИЛИЩЕ
          </span>
          <span className="text-[9px] font-bold">
            {stats.usedGb} / {stats.totalGb} GB
          </span>
        </div>
        <div className="h-1 w-full overflow-hidden rounded-full bg-surface-container">
          <div
            className="h-full bg-primary transition-all duration-300"
            style={{ width: `${usagePercent}%` }}
          />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-lg border border-black/5 bg-surface-panel p-2.5">
          <p className="text-[7px] font-bold uppercase tracking-widest opacity-40">
            ЧАСОВ
          </p>
          <p className="text-base font-bold leading-tight">
            {formatNumber(stats.hours)}
          </p>
        </div>
        <div className="rounded-lg border border-black/5 bg-surface-panel p-2.5">
          <p className="text-[7px] font-bold uppercase tracking-widest opacity-40">
            ОБЪЕКТОВ
          </p>
          <p className="text-base font-bold leading-tight">
            {formatNumber(stats.objects)}
          </p>
        </div>
      </div>
    </div>
  );
}
