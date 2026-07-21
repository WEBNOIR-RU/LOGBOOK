import type { StorageStats } from "../../types";

interface StorageWidgetProps {
  stats: StorageStats;
  /** company — корпоративное хранилище (другой тон и подписи) */
  variant?: "personal" | "company";
}

function formatNumber(value: number) {
  return value.toLocaleString("ru-RU");
}

export function StorageWidget({
  stats,
  variant = "personal",
}: StorageWidgetProps) {
  const isCompany = variant === "company";
  const usagePercent =
    stats.limitHours > 0
      ? Math.min(100, Math.round((stats.usedHours / stats.limitHours) * 100))
      : 0;

  return (
    <div
      className={[
        "space-y-3 p-4 shadow-sm",
        isCompany
          ? "rounded-lg border border-blue-100/70 bg-gradient-to-b from-blue-50/40 via-white to-white"
          : "rounded-xl border border-border-muted bg-white",
      ].join(" ")}
    >
      <div>
        <div className="mb-1.5 flex items-end justify-between">
          <span
            className={[
              "text-[8px] font-bold uppercase tracking-widest",
              isCompany ? "text-on-surface-variant opacity-50" : "opacity-50",
            ].join(" ")}
          >
            {isCompany ? "Хранилище компании" : "Хранилище"}
          </span>
          <span className="text-[9px] font-bold text-on-surface">
            {stats.usedHoursLabel} / {stats.limitHoursLabel} ч
          </span>
        </div>
        <div
          className={[
            "h-1 w-full overflow-hidden rounded-full",
            isCompany ? "bg-blue-50" : "bg-surface-container",
          ].join(" ")}
        >
          <div
            className={[
              "h-full transition-all duration-300",
              isCompany ? "bg-accent-blue" : "bg-primary",
            ].join(" ")}
            style={{ width: `${usagePercent}%` }}
          />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div
          className={[
            "rounded-lg border p-2.5",
            isCompany
              ? "border-blue-50 bg-white/80"
              : "border-black/5 bg-surface-panel",
          ].join(" ")}
        >
          <p className="text-[7px] font-bold uppercase tracking-widest text-on-surface-variant opacity-40">
            Встреч
          </p>
          <p className="text-base font-bold leading-tight text-on-surface">
            {formatNumber(stats.meetings)}
            <span className="text-[11px] font-semibold text-on-surface-variant opacity-50">
              {" "}
              / {formatNumber(stats.meetingsLimit)}
            </span>
          </p>
        </div>
        <div
          className={[
            "rounded-lg border p-2.5",
            isCompany
              ? "border-blue-50 bg-white/80"
              : "border-black/5 bg-surface-panel",
          ].join(" ")}
        >
          <p className="text-[7px] font-bold uppercase tracking-widest text-on-surface-variant opacity-40">
            Объектов
          </p>
          <p className="text-base font-bold leading-tight text-on-surface">
            {formatNumber(stats.objects)}
          </p>
        </div>
      </div>
    </div>
  );
}
