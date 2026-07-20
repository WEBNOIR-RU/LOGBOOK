import { CalendarWidget } from "../widgets/CalendarWidget";
import { CompanyMembersWidget } from "../widgets/CompanyMembersWidget";
import { PromoCard } from "../widgets/PromoCard";
import { StorageWidget } from "../widgets/StorageWidget";
import type { CalendarEvent, CompanyMember, StorageStats } from "../../types";

interface RightPanelProps {
  events: CalendarEvent[];
  storageStats: StorageStats;
  promo: { badge: string; title: string; imageUrl: string };
  /** На экране «Компания» вместо календаря показываем сотрудников */
  variant?: "default" | "company";
  companyMembers?: CompanyMember[];
  pendingInvites?: number;
}

export function RightPanel({
  events,
  storageStats,
  promo,
  variant = "default",
  companyMembers = [],
  pendingInvites = 1,
}: RightPanelProps) {
  return (
    <aside className="no-scrollbar mr-3 flex h-full w-[28%] shrink-0 flex-col gap-3 overflow-y-auto px-[5px] pt-[5px] pb-4 min-[1800px]:w-[32%]">
      {variant === "company" ? (
        <>
          <CalendarWidget events={events} />
          <CompanyMembersWidget
            members={companyMembers}
            pendingInvites={pendingInvites}
          />
          <StorageWidget stats={storageStats} />
        </>
      ) : (
        <>
          <CalendarWidget events={events} />
          <StorageWidget stats={storageStats} />
          <PromoCard
            badge={promo.badge}
            title={promo.title}
            imageUrl={promo.imageUrl}
          />
        </>
      )}
    </aside>
  );
}
