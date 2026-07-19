import { CalendarWidget } from "../widgets/CalendarWidget";
import { PromoCard } from "../widgets/PromoCard";
import { StorageWidget } from "../widgets/StorageWidget";
import type { CalendarEvent, StorageStats } from "../../types";

interface RightPanelProps {
  events: CalendarEvent[];
  storageStats: StorageStats;
  promo: { badge: string; title: string; imageUrl: string };
}

export function RightPanel({ events, storageStats, promo }: RightPanelProps) {
  return (
    <aside className="w-[28%] h-full shrink-0 py-4 px-[5px] mr-3 overflow-hidden space-y-5">
      <CalendarWidget events={events} />
      <StorageWidget stats={storageStats} />
      <PromoCard badge={promo.badge} title={promo.title} imageUrl={promo.imageUrl} />
    </aside>
  );
}
