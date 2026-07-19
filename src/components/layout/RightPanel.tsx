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
    <aside className="no-scrollbar mr-3 h-full w-[28%] shrink-0 space-y-5 overflow-y-auto px-[5px] pt-[5px] pb-4">
      <CalendarWidget events={events} />
      <StorageWidget stats={storageStats} />
      <PromoCard badge={promo.badge} title={promo.title} imageUrl={promo.imageUrl} />
    </aside>
  );
}
