import { CalendarWidget } from "../widgets/CalendarWidget";
import { CalendarAiChat } from "../widgets/CalendarAiChat";
import { CompanyMembersWidget } from "../widgets/CompanyMembersWidget";
import { PromoCard } from "../widgets/PromoCard";
import { StorageWidget } from "../widgets/StorageWidget";
import type { CalendarEvent, CompanyMember, StorageStats } from "../../types";

interface RightPanelProps {
  events: CalendarEvent[];
  storageStats: StorageStats;
  promo: { badge: string; title: string; imageUrl: string };
  /** company — сотрудники; calendar — ИИ-чат для событий */
  variant?: "default" | "company" | "calendar";
  companyMembers?: CompanyMember[];
  pendingInvites?: number;
  onCreateCalendarEvent?: (event: CalendarEvent) => void;
  onDeleteCalendarEvent?: (eventId: string) => void;
}

export function RightPanel({
  events,
  storageStats,
  promo,
  variant = "default",
  companyMembers = [],
  pendingInvites = 1,
  onCreateCalendarEvent,
  onDeleteCalendarEvent,
}: RightPanelProps) {
  const isCalendar = variant === "calendar";

  return (
    <aside
      className={[
        "no-scrollbar mr-3 flex h-full w-[28%] shrink-0 flex-col gap-3 px-[5px] pt-[5px] pb-4 min-[1800px]:w-[32%]",
        isCalendar ? "min-h-0 overflow-hidden" : "overflow-y-auto",
      ].join(" ")}
    >
      {variant === "company" ? (
        <>
          <CalendarWidget events={events} />
          <CompanyMembersWidget
            members={companyMembers}
            pendingInvites={pendingInvites}
          />
          <StorageWidget stats={storageStats} />
        </>
      ) : isCalendar ? (
        <div className="min-h-0 flex-1">
          <CalendarAiChat
            events={events}
            onCreateEvent={onCreateCalendarEvent ?? (() => undefined)}
            onDeleteEvent={onDeleteCalendarEvent ?? (() => undefined)}
          />
        </div>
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
