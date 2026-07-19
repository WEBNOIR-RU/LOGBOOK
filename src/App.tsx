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
import type { DocumentTag, NavItem } from "./types";
import {
  areas as seedAreas,
  breadcrumb,
  calendarEvents,
  currentUser,
  documents as seedDocuments,
  promoCard,
  storageStats,
} from "./data/mock";
import { Header } from "./components/layout/Header";
import { RightPanel } from "./components/layout/RightPanel";
import { Sidebar } from "./components/layout/Sidebar";
import { TopRootDropOverlay } from "./components/areas/TopRootDropOverlay";
import { AreasView, PlaceholderView, SearchView } from "./components/views/MainViews";
import { ProfileView } from "./components/views/ProfileView";
import { Toast } from "./components/ui/Toast";
import { useDragSession } from "./hooks/useDragSession";
import {
  createDocument,
  createEmptyArea,
  moveDocument,
  syncAreaFileCounts,
} from "./lib/archive";
import { isProfileTab, navFromPathname, pathForNav } from "./lib/routes";
import { loadArchive, saveArchive } from "./lib/storage";

function AppLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const { areaId, tab } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();

  const activeNav = navFromPathname(location.pathname);
  const selectedAreaId = activeNav === "areas" && areaId ? areaId : null;
  const searchQuery = searchParams.get("q") ?? "";

  const [areasList, setAreasList] = useState(
    () => loadArchive(seedAreas, seedDocuments).areas,
  );
  const [documentsList, setDocumentsList] = useState(() => {
    // Reuse the same localStorage snapshot as areas on first paint.
    return loadArchive(seedAreas, seedDocuments).documents;
  });
  const [rootDropActive, setRootDropActive] = useState(false);
  const [folderDropId, setFolderDropId] = useState<string | null>(null);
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
    if (!selectedAreaId) return;
    const exists = areasList.some((area) => area.id === selectedAreaId);
    if (!exists) {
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

  const handleAreaSelect = useCallback(
    (nextAreaId: string | null) => {
      navigate(nextAreaId ? `/folder/${nextAreaId}` : "/");
    },
    [navigate],
  );

  const handleCreateFolder = useCallback(
    (title: string, subtitle: string, coverUrl?: string) => {
      const area = createEmptyArea(title, subtitle, coverUrl);
      setAreasList((current) => [...current, area]);
      navigate(`/folder/${area.id}`);
    },
    [navigate],
  );

  const handleDeleteFolder = useCallback(
    (deleteAreaId: string) => {
      setAreasList((current) => current.filter((area) => area.id !== deleteAreaId));
      setDocumentsList((current) =>
        current.filter((doc) => doc.areaId !== deleteAreaId),
      );
      if (selectedAreaId === deleteAreaId) {
        navigate("/");
      }
    },
    [navigate, selectedAreaId],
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
    navigate("/");
  }, [navigate]);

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
      profile: "Профиль",
    };
    return {
      parent: activeNav === "profile" ? "АККАУНТ" : breadcrumb.parent,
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
            draggedDocumentId={draggedId}
            folderDropId={folderDropId}
            onAreaSelect={handleAreaSelect}
            onCreateFolder={handleCreateFolder}
            onDeleteFolder={handleDeleteFolder}
            onAddFile={handleAddFile}
            onDeleteFile={handleDeleteFile}
            onMoveFile={handleMoveFile}
            onDragStart={startDrag}
            onDragEnd={handleDragEnd}
            onFolderDragEnter={handleFolderDragEnter}
            onFolderDragLeave={handleFolderDragLeave}
            onFolderDrop={handleFolderDrop}
          />
        );
      case "folders":
        return (
          <PlaceholderView
            title="Компания"
            description="Раздел в разработке. Здесь будет структура компании и команд."
          />
        );
      case "calendar":
        return (
          <PlaceholderView
            title="Календарь"
            description="Раздел в разработке. Здесь будет полноэкранный календарь событий."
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
      case "profile":
        return (
          <ProfileView
            user={currentUser}
            activeTab={isProfileTab(tab) ? tab : "info"}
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
              events={calendarEvents}
              storageStats={storageStats}
              promo={promoCard}
            />
          </div>
        </main>
      </div>
      {toastMessage && (
        <Toast message={toastMessage} onClose={() => setToastMessage(null)} />
      )}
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
        <Route path="profile" element={<Navigate to="/profile/info" replace />} />
        <Route path="profile/:tab" element={<RouteSlot />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
