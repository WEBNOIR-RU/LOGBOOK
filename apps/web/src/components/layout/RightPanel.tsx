import { AnimatePresence, motion } from "motion/react";
import { CalendarWidget } from "../widgets/CalendarWidget";
import { CalendarAiChat } from "../widgets/CalendarAiChat";
import { DocumentAiChat } from "../widgets/DocumentAiChat";
import { CompanyMembersWidget } from "../widgets/CompanyMembersWidget";
import { CompanyPanelEmptyState } from "../widgets/CompanyPanelEmptyState";
import { StorageWidget } from "../widgets/StorageWidget";
import type {
  CalendarDayRecord,
  CalendarEvent,
  CompanyMember,
  Document,
  StorageStats,
} from "../../types";

interface RightPanelProps {
  events: CalendarEvent[];
  dayRecords?: CalendarDayRecord[];
  storageStats: StorageStats;
  promo: { badge: string; title: string; imageUrl: string };
  /** company — сотрудники; calendar — ИИ-чат; document — чат по файлу/папке */
  variant?: "default" | "company" | "calendar" | "document";
  companyMembers?: CompanyMember[];
  companyId?: number | null;
  hasTeamCompany?: boolean;
  canManageCompany?: boolean;
  pendingInvites?: number;
  onCompanyInviteSent?: () => void;
  onCreateCalendarEvent?: (event: CalendarEvent) => void;
  onDeleteCalendarEvent?: (eventId: string) => void;
  onOpenDayRecord?: (record: CalendarDayRecord) => void;
  documentChatDocuments?: Document[];
  documentChatScope?: "file" | "folder";
  documentChatFolderTitle?: string;
  documentChatHistoryKey?: string | null;
  documentChatWorkspaceId?: number | null;
  documentChatScopeType?: "document" | "folder" | null;
  documentChatScopeId?: number | null;
  calendarChatHistoryKey?: string | null;
  calendarChatWorkspaceId?: number | null;
  onUpdateDocumentReport?: (documentId: string, reportMarkdown: string) => void;
  /** inline — desktop sidebar column; sheet — full-width mobile bottom sheet */
  layout?: "inline" | "sheet";
  onCloseSheet?: () => void;
  usage?: import("../../lib/api").ApiUsage | null;
}

const panelTransition = {
  duration: 0.32,
  ease: [0.2, 1, 0.2, 1] as const,
};

export function RightPanel({
  events,
  dayRecords = [],
  storageStats,
  promo: _promo,
  variant = "default",
  companyMembers = [],
  companyId = null,
  hasTeamCompany = false,
  canManageCompany = false,
  pendingInvites = 0,
  onCompanyInviteSent,
  onCreateCalendarEvent,
  onDeleteCalendarEvent,
  onOpenDayRecord,
  documentChatDocuments = [],
  documentChatScope = "folder",
  documentChatFolderTitle,
  documentChatHistoryKey = null,
  documentChatWorkspaceId = null,
  documentChatScopeType = null,
  documentChatScopeId = null,
  calendarChatHistoryKey = null,
  calendarChatWorkspaceId = null,
  onUpdateDocumentReport,
  layout = "inline",
  onCloseSheet,
  usage = null,
}: RightPanelProps) {
  const isCalendar = variant === "calendar";
  const isDocument = variant === "document";
  const isCompany = variant === "company";
  const isSheet = layout === "sheet";
  const panelKey = isDocument
    ? `document-${documentChatScope}-${documentChatDocuments.map((doc) => doc.id).join(",")}`
    : variant;

  const panelContent = (
    <>
      {isCompany ? (
        hasTeamCompany ? (
          <>
            <CalendarWidget
              events={events}
              dayRecords={dayRecords}
              variant="company"
              onOpenDayRecord={onOpenDayRecord}
            />
            <CompanyMembersWidget
              members={companyMembers}
              companyId={companyId}
              canManage={canManageCompany}
              pendingInvites={pendingInvites}
              onInviteSent={onCompanyInviteSent}
            />
            <StorageWidget stats={storageStats} variant="company" />
          </>
        ) : (
          <CompanyPanelEmptyState />
        )
      ) : isCalendar ? (
        <div
          className={
            isSheet ? "flex h-full min-h-0 flex-col" : "min-h-0 flex-1"
          }
        >
          <CalendarAiChat
            events={events}
            historyKey={calendarChatHistoryKey}
            workspaceId={calendarChatWorkspaceId}
            onCreateEvent={onCreateCalendarEvent ?? (() => undefined)}
            onDeleteEvent={onDeleteCalendarEvent ?? (() => undefined)}
            flush={isSheet}
            onClose={isSheet ? onCloseSheet : undefined}
            usage={usage}
          />
        </div>
      ) : isDocument ? (
        <div
          className={
            isSheet ? "flex h-full min-h-0 flex-col" : "min-h-0 flex-1"
          }
        >
          <DocumentAiChat
            key={documentChatHistoryKey ?? "document-chat"}
            documents={documentChatDocuments}
            scope={documentChatScope}
            folderTitle={documentChatFolderTitle}
            historyKey={documentChatHistoryKey}
            workspaceId={documentChatWorkspaceId}
            chatScopeType={documentChatScopeType}
            chatScopeId={documentChatScopeId}
            onUpdateReport={onUpdateDocumentReport}
            flush={isSheet}
            onClose={isSheet ? onCloseSheet : undefined}
            usage={usage}
          />
        </div>
      ) : (
        <>
          <CalendarWidget
            events={events}
            dayRecords={dayRecords}
            onOpenDayRecord={onOpenDayRecord}
          />
          <StorageWidget stats={storageStats} />
        </>
      )}
    </>
  );

  if (isSheet) {
    return (
      <div className="flex h-full min-h-0 flex-col overflow-hidden">
        {panelContent}
      </div>
    );
  }

  return (
    <aside
      className={[
        "relative flex h-full w-full flex-col pl-[5px] pr-4 pt-[5px] pb-4",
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
          {panelContent}
        </motion.div>
      </AnimatePresence>
    </aside>
  );
}
