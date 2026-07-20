import { AnimatePresence, motion } from "motion/react";
import { CalendarWidget } from "../widgets/CalendarWidget";
import { CalendarAiChat } from "../widgets/CalendarAiChat";
import { DocumentAiChat } from "../widgets/DocumentAiChat";
import { CompanyMembersWidget } from "../widgets/CompanyMembersWidget";
import { PromoCard } from "../widgets/PromoCard";
import { StorageWidget } from "../widgets/StorageWidget";
import type {
  CalendarEvent,
  CompanyMember,
  Document,
  StorageStats,
} from "../../types";

interface RightPanelProps {
  events: CalendarEvent[];
  storageStats: StorageStats;
  promo: { badge: string; title: string; imageUrl: string };
  /** company — сотрудники; calendar — ИИ-чат; document — чат по файлу/папке */
  variant?: "default" | "company" | "calendar" | "document";
  companyMembers?: CompanyMember[];
  pendingInvites?: number;
  onCreateCalendarEvent?: (event: CalendarEvent) => void;
  onDeleteCalendarEvent?: (eventId: string) => void;
  documentChatDocuments?: Document[];
  documentChatScope?: "file" | "folder";
  documentChatFolderTitle?: string;
  onUpdateDocumentReport?: (documentId: string, reportMarkdown: string) => void;
}

const panelTransition = {
  duration: 0.32,
  ease: [0.2, 1, 0.2, 1] as const,
};

export function RightPanel({
  events,
  storageStats,
  promo,
  variant = "default",
  companyMembers = [],
  pendingInvites = 1,
  onCreateCalendarEvent,
  onDeleteCalendarEvent,
  documentChatDocuments = [],
  documentChatScope = "folder",
  documentChatFolderTitle,
  onUpdateDocumentReport,
}: RightPanelProps) {
  const isCalendar = variant === "calendar";
  const isDocument = variant === "document";
  const isCompany = variant === "company";
  const panelKey = isDocument
    ? `document-${documentChatScope}-${documentChatDocuments.map((doc) => doc.id).join(",")}`
    : variant;

  return (
    <aside
      className={[
        "relative flex h-full w-[28%] shrink-0 flex-col pl-[5px] pr-4 pt-[5px] pb-4 min-[1800px]:w-[32%]",
        "min-h-0 overflow-hidden",
      ].join(" ")}
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={panelKey}
          initial={{ x: "28%", opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: "28%", opacity: 0 }}
          transition={panelTransition}
          className={[
            "no-scrollbar absolute bottom-4 left-[5px] right-4 top-[5px] flex flex-col gap-3",
            isCalendar || isDocument
              ? "min-h-0 overflow-hidden"
              : "overflow-y-auto",
          ].join(" ")}
        >
          {isCompany ? (
            <>
              <CalendarWidget events={events} variant="company" />
              <CompanyMembersWidget
                members={companyMembers}
                pendingInvites={pendingInvites}
              />
              <StorageWidget stats={storageStats} variant="company" />
            </>
          ) : isCalendar ? (
            <div className="min-h-0 flex-1">
              <CalendarAiChat
                events={events}
                onCreateEvent={onCreateCalendarEvent ?? (() => undefined)}
                onDeleteEvent={onDeleteCalendarEvent ?? (() => undefined)}
              />
            </div>
          ) : isDocument ? (
            <div className="min-h-0 flex-1">
              <DocumentAiChat
                key={`${documentChatScope}-${documentChatDocuments.map((doc) => doc.id).join(",")}`}
                documents={documentChatDocuments}
                scope={documentChatScope}
                folderTitle={documentChatFolderTitle}
                onUpdateReport={onUpdateDocumentReport}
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
        </motion.div>
      </AnimatePresence>
    </aside>
  );
}
