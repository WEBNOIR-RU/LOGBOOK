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
    <div className="bg-white border border-border-muted rounded-xl p-4 space-y-4 shadow-sm">
      <div>
        <div className="flex justify-between items-end mb-1.5">
          <span className="text-[8px] font-bold opacity-50 uppercase tracking-widest">
            ХРАНИЛИЩЕ
          </span>
          <span className="text-[9px] font-bold">
            {stats.usedGb} / {stats.totalGb} GB
          </span>
        </div>
        <div className="w-full h-1 bg-surface-container rounded-full overflow-hidden">
          <div
            className="bg-primary h-full transition-all duration-300"
            style={{ width: `${usagePercent}%` }}
          />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div className="p-2.5 bg-surface-panel rounded-lg border border-black/5">
          <p className="text-[7px] opacity-40 uppercase font-bold tracking-widest">ЧАСОВ</p>
          <p className="font-bold text-base leading-tight">{formatNumber(stats.hours)}</p>
        </div>
        <div className="p-2.5 bg-surface-panel rounded-lg border border-black/5">
          <p className="text-[7px] opacity-40 uppercase font-bold tracking-widest">ОБЪЕКТОВ</p>
          <p className="font-bold text-base leading-tight">{formatNumber(stats.objects)}</p>
        </div>
      </div>
    </div>
  );
}
