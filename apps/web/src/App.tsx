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
import { AreasView, SearchView } from "./components/views/MainViews";
import { ProfileView } from "./components/views/ProfileView";
import { SupportView } from "./components/views/SupportView";
import { CookieConsent } from "./components/ui/CookieConsent";
import { Toast } from "./components/ui/Toast";
import { useDragSession } from "./hooks/useDragSession";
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
  const { areaId, tab } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();

  const activeNav = navFromPathname(location.pathname);
  const selectedAreaId = activeNav === "areas" && areaId ? areaId : null;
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

  const handleDeleteFile = useCallback((documentId: string) => {
    setDocumentsList((current) => current.filter((doc) => doc.id !== documentId));
  }, []);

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
    navigate(areasHomePath());
  }, [areasHomePath, navigate]);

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

  const currentBreadcrumb = useMemo(() => {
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
  }, [activeNav, selectedAreaId, areas]);

  const mainContent = () => {
    switch (activeNav) {
      case "areas":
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
              activeNav === "areas" && selectedAreaId
                ? () => setIsEditFolderOpen(true)
                : undefined
            }
          />
          <TopRootDropOverlay
            active={activeNav === "areas" && selectedAreaId !== null && isDragging}
            highlighted={rootDropActive}
            onDragOver={handleRootDragOver}
            onDragEnter={handleRootDragEnter}
            onDragLeave={handleRootDragLeave}
            onDrop={handleRootDrop}
          />
          <div className="flex min-h-0 flex-grow overflow-hidden">
            {mainContent()}
            <RightPanel
              events={calendarEventList}
              storageStats={storageStats}
              promo={promoCard}
              variant={
                activeNav === "folders"
                  ? "company"
                  : activeNav === "calendar"
                    ? "calendar"
                    : "default"
              }
              companyMembers={companyMembers}
              onCreateCalendarEvent={handleCreateCalendarEvent}
              onDeleteCalendarEvent={handleDeleteCalendarEvent}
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
        <Route path="folder/:areaId" element={<RouteSlot />} />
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
