import { useCallback, useEffect, useMemo, useState, type DragEvent } from "react";
import {
  Navigate,
  Outlet,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import type { CalendarEvent, DocumentTag, NavItem } from "./types";
import {
  areas as seedAreas,
  breadcrumb,
  calendarEvents as seedCalendarEvents,
  companyFolders,
  companyMembers,
  companyName,
  currentUser,
  documents as seedDocuments,
  promoCard,
  storageStats,
} from "./data/mock";
import { Header } from "./components/layout/Header";
import { RightPanel } from "./components/layout/RightPanel";
import { Sidebar } from "./components/layout/Sidebar";
import { EditFolderModal } from "./components/areas/EditFolderModal";
import { TopRootDropOverlay } from "./components/areas/TopRootDropOverlay";
import { CompanyView } from "./components/views/CompanyView";
import { CalendarView } from "./components/views/CalendarView";
import { DocumentView } from "./components/views/DocumentView";
import { AreasView, SearchView } from "./components/views/MainViews";
import { ProfileView } from "./components/views/ProfileView";
import { SupportView } from "./components/views/SupportView";
import { CookieConsent } from "./components/ui/CookieConsent";
import { Toast } from "./components/ui/Toast";
import { useDragSession } from "./hooks/useDragSession";
import { AnimatePresence, motion } from "motion/react";
import {
  createDocument,
  createEmptyArea,
  moveDocument,
  shareArea,
  removeAreaMember,
  suggestMergedFolderTitle,
  syncAreaFileCounts,
} from "./lib/archive";
import { isProfileTab, navFromPathname, pathForNav } from "./lib/routes";
import {
  loadArchive,
  loadCalendarEvents,
  saveArchive,
  saveCalendarEvents,
} from "./lib/storage";

function AppLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const { areaId, tab, documentId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();

  const activeNav = navFromPathname(location.pathname);
  const selectedAreaId = activeNav === "areas" && areaId ? areaId : null;
  const selectedDocumentId =
    activeNav === "areas" && documentId ? documentId : null;
  const searchQuery = searchParams.get("q") ?? "";
  const folderFilter =
    activeNav === "areas" && searchParams.get("filter") === "shared"
      ? "shared"
      : "all";

  const [areasList, setAreasList] = useState(
    () => loadArchive(seedAreas, seedDocuments).areas,
  );
  const [documentsList, setDocumentsList] = useState(() => {
    // Reuse the same localStorage snapshot as areas on first paint.
    return loadArchive(seedAreas, seedDocuments).documents;
  });
  const [calendarEventList, setCalendarEventList] = useState<CalendarEvent[]>(
    () => loadCalendarEvents(seedCalendarEvents),
  );
  const [rootDropActive, setRootDropActive] = useState(false);
  const [folderDropId, setFolderDropId] = useState<string | null>(null);
  const [isEditFolderOpen, setIsEditFolderOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const { draggedId, draggedIdRef, isDragging, startDrag, clearDrag } =
    useDragSession();

  const areas = useMemo(
    () => syncAreaFileCounts(areasList, documentsList),
    [areasList, documentsList],
  );

  useEffect(() => {
    saveArchive(areasList, documentsList);
  }, [areasList, documentsList]);

  useEffect(() => {
    saveCalendarEvents(calendarEventList);
  }, [calendarEventList]);

  useEffect(() => {
    if (!selectedAreaId) {
      setIsEditFolderOpen(false);
      return;
    }
    const exists = areasList.some((area) => area.id === selectedAreaId);
    if (!exists) {
      setIsEditFolderOpen(false);
      navigate("/", { replace: true });
    }
  }, [areasList, navigate, selectedAreaId]);

  useEffect(() => {
    if (!selectedDocumentId) return;
    const doc = documentsList.find((item) => item.id === selectedDocumentId);
    if (!doc) {
      navigate(selectedAreaId ? `/folder/${selectedAreaId}` : "/", {
        replace: true,
      });
      return;
    }
    if (selectedAreaId && doc.areaId !== selectedAreaId) {
      navigate(`/folder/${doc.areaId}/doc/${doc.id}`, { replace: true });
      return;
    }
    if (!selectedAreaId && doc.areaId) {
      navigate(`/folder/${doc.areaId}/doc/${doc.id}`, { replace: true });
    }
  }, [documentsList, navigate, selectedAreaId, selectedDocumentId]);

  useEffect(() => {
    if (activeNav !== "profile") return;
    if (!isProfileTab(tab)) {
      navigate("/profile/info", { replace: true });
    }
  }, [activeNav, navigate, tab]);

  const resetDropHighlights = useCallback(() => {
    setRootDropActive(false);
    setFolderDropId(null);
  }, []);

  const handleDragEnd = useCallback(() => {
    clearDrag();
    resetDropHighlights();
  }, [clearDrag, resetDropHighlights]);

  const handleNavChange = useCallback(
    (item: NavItem) => {
      navigate(pathForNav(item));
    },
    [navigate],
  );

  const areasHomePath = useCallback(() => {
    return folderFilter === "shared" ? "/?filter=shared" : "/";
  }, [folderFilter]);

  const handleAreaSelect = useCallback(
    (nextAreaId: string | null) => {
      if (!nextAreaId) {
        navigate(areasHomePath());
        return;
      }
      navigate(
        folderFilter === "shared"
          ? `/folder/${nextAreaId}?filter=shared`
          : `/folder/${nextAreaId}`,
      );
    },
    [areasHomePath, folderFilter, navigate],
  );

  const handleCreateFolder = useCallback(
    (title: string, subtitle: string, coverUrl?: string) => {
      const area = createEmptyArea(title, subtitle, coverUrl);
      setAreasList((current) => [...current, area]);
      navigate(`/folder/${area.id}`);
    },
    [navigate],
  );

  const handleMergeDocumentsIntoFolder = useCallback(
    (sourceId: string, targetId: string) => {
      if (sourceId === targetId) return;

      const source = documentsList.find((doc) => doc.id === sourceId);
      const target = documentsList.find((doc) => doc.id === targetId);
      if (!source || !target) return;

      // Только файлы на главной (без areaId)
      if (source.areaId || target.areaId) return;

      const area = createEmptyArea(
        suggestMergedFolderTitle(target.title, source.title),
        "Личная",
      );

      setAreasList((current) => [...current, area]);
      setDocumentsList((current) =>
        current.map((doc) =>
          doc.id === sourceId || doc.id === targetId
            ? { ...doc, areaId: area.id }
            : doc,
        ),
      );
      setToastMessage(`Создана папка «${area.title}» с 2 файлами`);
    },
    [documentsList],
  );

  const handleTogglePinFolder = useCallback((areaId: string) => {
    setAreasList((current) =>
      current.map((area) =>
        area.id === areaId ? { ...area, pinned: !area.pinned } : area,
      ),
    );
  }, []);

  const handleTogglePinDocument = useCallback((documentId: string) => {
    setDocumentsList((current) =>
      current.map((doc) =>
        doc.id === documentId ? { ...doc, pinned: !doc.pinned } : doc,
      ),
    );
  }, []);

  const handleDeleteFolder = useCallback(
    (deleteAreaId: string) => {
      setAreasList((current) => current.filter((area) => area.id !== deleteAreaId));
      setDocumentsList((current) =>
        current.filter((doc) => doc.areaId !== deleteAreaId),
      );
      if (selectedAreaId === deleteAreaId) {
        navigate(areasHomePath());
      }
    },
    [areasHomePath, navigate, selectedAreaId],
  );

  const handleShareFolder = useCallback(
    (shareAreaId: string, inviteHandle: string) => {
      setAreasList((current) =>
        current.map((area) =>
          area.id === shareAreaId ? shareArea(area, inviteHandle) : area,
        ),
      );
    },
    [],
  );

  const handleRemoveMember = useCallback((areaId: string, memberId: string) => {
    setAreasList((current) =>
      current.map((area) =>
        area.id === areaId ? removeAreaMember(area, memberId) : area,
      ),
    );
    setToastMessage("Участник удалён");
  }, []);

  const handleCreateCalendarEvent = useCallback((event: CalendarEvent) => {
    setCalendarEventList((current) => [...current, event]);
    setToastMessage("Событие создано");
  }, []);

  const handleUpdateCalendarEvent = useCallback((event: CalendarEvent) => {
    setCalendarEventList((current) =>
      current.map((item) => (item.id === event.id ? event : item)),
    );
    setToastMessage("Событие обновлено");
  }, []);

  const handleDeleteCalendarEvent = useCallback((eventId: string) => {
    setCalendarEventList((current) =>
      current.filter((item) => item.id !== eventId),
    );
    setToastMessage("Событие удалено");
  }, []);

  const handleUpdateFolder = useCallback(
    (payload: { title: string; subtitle: string; coverUrl: string }) => {
      if (!selectedAreaId) return;
      setAreasList((current) =>
        current.map((area) =>
          area.id === selectedAreaId
            ? {
                ...area,
                title: payload.title,
                subtitle: payload.subtitle,
                coverUrl: payload.coverUrl,
              }
            : area,
        ),
      );
      setIsEditFolderOpen(false);
      setToastMessage("Папка обновлена");
    },
    [selectedAreaId],
  );

  const editingArea = useMemo(
    () => areas.find((area) => area.id === selectedAreaId) ?? null,
    [areas, selectedAreaId],
  );

  const handleFolderFilterChange = useCallback(
    (filter: "all" | "shared") => {
      if (filter === "shared") {
        setSearchParams({ filter: "shared" }, { replace: true });
        return;
      }
      setSearchParams({}, { replace: true });
    },
    [setSearchParams],
  );

  const handleAddFile = useCallback(
    (title: string, targetAreaId: string | null, tag: DocumentTag) => {
      setDocumentsList((current) => [
        ...current,
        createDocument(title, targetAreaId, tag),
      ]);
    },
    [],
  );

  const handleDeleteFile = useCallback(
    (deleteDocumentId: string) => {
      setDocumentsList((current) =>
        current.filter((doc) => doc.id !== deleteDocumentId),
      );
      if (selectedDocumentId === deleteDocumentId) {
        if (selectedAreaId) {
          navigate(
            folderFilter === "shared"
              ? `/folder/${selectedAreaId}?filter=shared`
              : `/folder/${selectedAreaId}`,
          );
        } else {
          navigate(areasHomePath());
        }
      }
    },
    [
      areasHomePath,
      folderFilter,
      navigate,
      selectedAreaId,
      selectedDocumentId,
    ],
  );

  const handleOpenDocument = useCallback(
    (openDocumentId: string) => {
      const doc = documentsList.find((item) => item.id === openDocumentId);
      if (!doc) return;
      const qs = folderFilter === "shared" ? "?filter=shared" : "";
      if (doc.areaId) {
        navigate(`/folder/${doc.areaId}/doc/${doc.id}${qs}`);
        return;
      }
      navigate(`/doc/${doc.id}${qs}`);
    },
    [documentsList, folderFilter, navigate],
  );

  const handleCloseDocument = useCallback(() => {
    if (selectedAreaId) {
      navigate(
        folderFilter === "shared"
          ? `/folder/${selectedAreaId}?filter=shared`
          : `/folder/${selectedAreaId}`,
      );
      return;
    }
    navigate(areasHomePath());
  }, [areasHomePath, folderFilter, navigate, selectedAreaId]);

  const handleUpdateDocumentReport = useCallback(
    (updateDocumentId: string, reportMarkdown: string) => {
      setDocumentsList((current) =>
        current.map((doc) =>
          doc.id === updateDocumentId ? { ...doc, reportMarkdown } : doc,
        ),
      );
      setToastMessage("Отчёт обновлён");
    },
    [],
  );

  const handleMoveFile = useCallback(
    (
      documentId: string,
      targetAreaId: string | null,
      options?: { silent?: boolean },
    ) => {
      const doc = documentsList.find((item) => item.id === documentId);
      if (!doc) return;

      const currentAreaId = doc.areaId ?? null;
      if (currentAreaId === targetAreaId) return;

      setDocumentsList((current) => moveDocument(current, documentId, targetAreaId));

      if (options?.silent) return;

      const targetName = targetAreaId
        ? (areasList.find((area) => area.id === targetAreaId)?.title ?? "папку")
        : "Главная";
      setToastMessage(`«${doc.title}» перемещён в «${targetName}»`);
    },
    [areasList, documentsList],
  );

  const resolveDraggedId = useCallback(
    (event: DragEvent) =>
      event.dataTransfer.getData("text/plain") || draggedIdRef.current,
    [draggedIdRef],
  );

  const handleRootDragOver = useCallback((event: DragEvent) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
  }, []);

  const handleRootDragEnter = useCallback((event: DragEvent) => {
    event.preventDefault();
    setRootDropActive(true);
  }, []);

  const handleRootDragLeave = useCallback(() => {
    setRootDropActive(false);
  }, []);

  const handleRootDrop = useCallback(
    (event: DragEvent) => {
      event.preventDefault();
      event.stopPropagation();
      resetDropHighlights();

      const documentId = resolveDraggedId(event);
      if (!documentId) return;

      handleMoveFile(documentId, null);
      handleDragEnd();
    },
    [handleDragEnd, handleMoveFile, resetDropHighlights, resolveDraggedId],
  );

  const handleFolderDragEnter = useCallback((nextAreaId: string) => {
    setFolderDropId(nextAreaId);
  }, []);

  const handleFolderDragLeave = useCallback(() => {
    setFolderDropId(null);
  }, []);

  const handleFolderDrop = useCallback(
    (event: DragEvent, dropAreaId: string) => {
      event.preventDefault();
      event.stopPropagation();
      resetDropHighlights();

      const documentId = resolveDraggedId(event);
      if (!documentId) return;

      handleMoveFile(documentId, dropAreaId);
      handleDragEnd();
    },
    [handleDragEnd, handleMoveFile, resetDropHighlights, resolveDraggedId],
  );

  const handleNavigateRoot = useCallback(() => {
    if (selectedDocumentId) {
      const doc = documentsList.find((item) => item.id === selectedDocumentId);
      if (doc?.areaId) {
        navigate(
          folderFilter === "shared"
            ? `/folder/${doc.areaId}?filter=shared`
            : `/folder/${doc.areaId}`,
        );
        return;
      }
    }
    navigate(areasHomePath());
  }, [
    areasHomePath,
    documentsList,
    folderFilter,
    navigate,
    selectedDocumentId,
  ]);

  const handleSearchQueryChange = useCallback(
    (query: string) => {
      if (query) {
        setSearchParams({ q: query }, { replace: true });
      } else {
        setSearchParams({}, { replace: true });
      }
    },
    [setSearchParams],
  );

  const selectedDocument = useMemo(
    () =>
      selectedDocumentId
        ? (documentsList.find((doc) => doc.id === selectedDocumentId) ?? null)
        : null,
    [documentsList, selectedDocumentId],
  );

  const documentChatDocuments = useMemo(() => {
    if (selectedDocument) return [selectedDocument];
    if (selectedAreaId) {
      return documentsList.filter((doc) => doc.areaId === selectedAreaId);
    }
    return [];
  }, [documentsList, selectedAreaId, selectedDocument]);

  const currentBreadcrumb = useMemo(() => {
    if (activeNav === "areas" && selectedDocument) {
      const folder = selectedDocument.areaId
        ? areas.find((area) => area.id === selectedDocument.areaId)
        : null;
      return {
        parent: folder?.title ?? breadcrumb.current,
        current: selectedDocument.title,
      };
    }
    if (activeNav === "areas" && selectedAreaId) {
      const area = areas.find((a) => a.id === selectedAreaId);
      return {
        parent: breadcrumb.parent,
        current: area?.title ?? breadcrumb.current,
      };
    }
    const labels: Record<NavItem, string> = {
      areas: breadcrumb.current,
      folders: "Компания",
      calendar: "Календарь",
      search: "История",
      support: "Поддержка",
      profile: "Профиль",
    };
    return {
      parent:
        activeNav === "profile"
          ? "АККАУНТ"
          : activeNav === "support"
            ? "ПОМОЩЬ"
            : breadcrumb.parent,
      current: labels[activeNav],
    };
  }, [activeNav, selectedAreaId, selectedDocument, areas]);

  const mainContent = () => {
    switch (activeNav) {
      case "areas":
        if (selectedDocument) {
          const folderTitle = selectedDocument.areaId
            ? (areas.find((area) => area.id === selectedDocument.areaId)
                ?.title ?? null)
            : null;
          return (
            <DocumentView
              document={selectedDocument}
              folderTitle={folderTitle}
              onBack={handleCloseDocument}
              onUpdateReport={(reportMarkdown) =>
                handleUpdateDocumentReport(selectedDocument.id, reportMarkdown)
              }
            />
          );
        }
        return (
          <AreasView
            areas={areas}
            documents={documentsList}
            selectedAreaId={selectedAreaId}
            folderFilter={folderFilter}
            draggedDocumentId={draggedId}
            folderDropId={folderDropId}
            onAreaSelect={handleAreaSelect}
            onFolderFilterChange={handleFolderFilterChange}
            onCreateFolder={handleCreateFolder}
            onDeleteFolder={handleDeleteFolder}
            onShareFolder={handleShareFolder}
            onRemoveMember={handleRemoveMember}
            onAddFile={handleAddFile}
            onDeleteFile={handleDeleteFile}
            onMoveFile={handleMoveFile}
            onMergeDocumentsIntoFolder={handleMergeDocumentsIntoFolder}
            onTogglePinFolder={handleTogglePinFolder}
            onTogglePinDocument={handleTogglePinDocument}
            onOpenDocument={handleOpenDocument}
            onDragStart={startDrag}
            onDragEnd={handleDragEnd}
            onFolderDragEnter={handleFolderDragEnter}
            onFolderDragLeave={handleFolderDragLeave}
            onFolderDrop={handleFolderDrop}
          />
        );
      case "folders":
        return (
          <CompanyView
            companyName={companyName}
            memberCount={companyMembers.length}
            folders={companyFolders}
          />
        );
      case "calendar":
        return (
          <CalendarView
            events={calendarEventList}
            onCreateEvent={handleCreateCalendarEvent}
            onUpdateEvent={handleUpdateCalendarEvent}
            onDeleteEvent={handleDeleteCalendarEvent}
          />
        );
      case "search":
        return (
          <SearchView
            documents={documentsList}
            query={searchQuery}
            onQueryChange={handleSearchQueryChange}
            onOpenDocument={handleOpenDocument}
          />
        );
      case "support":
        return <SupportView />;
      case "profile":
        return (
          <ProfileView
            user={currentUser}
            activeTab={isProfileTab(tab) ? tab : "info"}
            sharedFolderCount={
              areas.filter((area) => area.visibility === "shared").length
            }
            onOpenSharedFolders={() => {
              navigate("/?filter=shared");
            }}
            onOpenCompany={() => {
              navigate("/company");
            }}
          />
        );
      default:
        return null;
    }
  };

  return (
    <>
      <div className="mesh-gradient" aria-hidden="true" />
      <div className="relative z-10 flex h-screen w-screen overflow-hidden">
        <Sidebar activeNav={activeNav} onNavChange={handleNavChange} />
        <main className="relative flex h-full flex-grow flex-col overflow-hidden bg-transparent">
          <Header
            breadcrumb={currentBreadcrumb}
            onNavigateRoot={activeNav === "areas" ? handleNavigateRoot : undefined}
            onEditFolder={
              activeNav === "areas" && selectedAreaId && !selectedDocumentId
                ? () => setIsEditFolderOpen(true)
                : undefined
            }
            userPlan={currentUser.plan}
            onUpgradePro={() => navigate("/profile/plans")}
          />
          <TopRootDropOverlay
            active={
              activeNav === "areas" &&
              selectedAreaId !== null &&
              !selectedDocumentId &&
              isDragging
            }
            highlighted={rootDropActive}
            onDragOver={handleRootDragOver}
            onDragEnter={handleRootDragEnter}
            onDragLeave={handleRootDragLeave}
            onDrop={handleRootDrop}
          />
          <div className="flex min-h-0 flex-grow overflow-hidden">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={
                  activeNav === "areas"
                    ? `areas-${selectedDocumentId ?? selectedAreaId ?? "home"}`
                    : activeNav
                }
                initial={{ opacity: 0, x: -16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 16 }}
                transition={{ duration: 0.28, ease: [0.2, 1, 0.2, 1] }}
                className="h-full min-h-0 w-[72%] shrink-0 overflow-hidden min-[1800px]:w-[68%]"
              >
                {mainContent()}
              </motion.div>
            </AnimatePresence>
            <RightPanel
              events={calendarEventList}
              storageStats={storageStats}
              promo={promoCard}
              variant={
                activeNav === "folders"
                  ? "company"
                  : activeNav === "calendar"
                    ? "calendar"
                    : activeNav === "areas" &&
                        (selectedDocumentId || selectedAreaId)
                      ? "document"
                      : "default"
              }
              companyMembers={companyMembers}
              onCreateCalendarEvent={handleCreateCalendarEvent}
              onDeleteCalendarEvent={handleDeleteCalendarEvent}
              documentChatDocuments={documentChatDocuments}
              documentChatScope={selectedDocumentId ? "file" : "folder"}
              documentChatFolderTitle={
                selectedAreaId
                  ? (areas.find((area) => area.id === selectedAreaId)?.title ??
                    undefined)
                  : undefined
              }
              onUpdateDocumentReport={handleUpdateDocumentReport}
            />
          </div>
        </main>
      </div>
      <EditFolderModal
        open={isEditFolderOpen}
        area={editingArea}
        onClose={() => setIsEditFolderOpen(false)}
        onSave={handleUpdateFolder}
      />
      {toastMessage && (
        <Toast message={toastMessage} onClose={() => setToastMessage(null)} />
      )}
      <CookieConsent />
      <Outlet />
    </>
  );
}

function RouteSlot() {
  return null;
}

export default function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<RouteSlot />} />
        <Route path="doc/:documentId" element={<RouteSlot />} />
        <Route path="folder/:areaId" element={<RouteSlot />} />
        <Route path="folder/:areaId/doc/:documentId" element={<RouteSlot />} />
        <Route path="company" element={<RouteSlot />} />
        <Route path="calendar" element={<RouteSlot />} />
        <Route path="history" element={<RouteSlot />} />
        <Route path="support" element={<RouteSlot />} />
        <Route path="profile" element={<Navigate to="/profile/info" replace />} />
        <Route path="profile/:tab" element={<RouteSlot />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
