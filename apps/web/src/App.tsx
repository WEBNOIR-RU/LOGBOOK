import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type DragEvent,
} from "react";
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
import type {
  Area,
  CalendarDayRecord,
  CalendarEvent,
  CompanyMember,
  Document,
  DocumentTag,
  NavItem,
  User,
} from "./types";
import {
  promoCard,
} from "./data/mock";
import { AppShellSkeleton } from "./components/layout/AppShellSkeleton";
import { Header } from "./components/layout/Header";
import { MobileBottomNav } from "./components/layout/MobileBottomNav";
import { MobileChatFab } from "./components/layout/MobileChatFab";
import { MobilePanelSheet } from "./components/layout/MobilePanelSheet";
import { RightPanel } from "./components/layout/RightPanel";
import { Sidebar } from "./components/layout/Sidebar";
import { WorkspaceAnnouncementBanner } from "./components/widgets/WorkspaceAnnouncementBanner";
import { EditFolderModal } from "./components/areas/EditFolderModal";
import { TopRootDropOverlay } from "./components/areas/TopRootDropOverlay";
import { CompanyView } from "./components/views/CompanyView";
import { CompanyEmptyView } from "./components/views/CompanyEmptyView";
import { CalendarView } from "./components/views/CalendarView";
import { DocumentView } from "./components/views/DocumentView";
import { AreasView, SearchView } from "./components/views/MainViews";
import { ProfileView } from "./components/views/ProfileView";
import { SupportView } from "./components/views/SupportView";
import { CookieConsent } from "./components/ui/CookieConsent";
import { Toast } from "./components/ui/Toast";
import { LoginPage } from "./components/auth/LoginPage";
import { RegisterPage } from "./components/auth/RegisterPage";
import { PrivacyPage, TermsPage } from "./components/auth/LegalPages";
import { AuthLayout } from "./components/auth/AuthLayout";
import { VkCompletePage } from "./components/auth/VkCompletePage";
import { useDragSession } from "./hooks/useDragSession";
import { useAppResume } from "./hooks/useAppResume";
import { useRealtimeEvents } from "./hooks/useRealtimeEvents";
import { bootstrapSession, getAuthSnapshot, getSessionId, logoutSession, subscribeAuth } from "./lib/auth";
import {
  createCalendarEventApi,
  createDocumentApi,
  createFolderApi,
  createTeamCompany,
  deleteDocumentApi,
  deleteFolderApi,
  acceptNotification,
  declineNotification,
  deleteCalendarEventApi,
  fetchCalendarEvents,
  fetchCompanyMembers,
  fetchCompanyPendingInviteCount,
  fetchDocumentDetail,
  fetchDocuments,
  fetchFolderDocuments,
  fetchFolders,
  fetchMe,
  fetchMyTeamCompany,
  fetchNotifications,
  fetchUsage,
  fetchWorkspaces,
  inviteFolderMember,
  leaveFolder,
  moveDocumentApi,
  removeFolderMember,
  renameDocumentApi,
  setDocumentPin,
  setFolderPin,
  updateCalendarEventApi,
  updateFolderApi,
  type ApiNotification,
  type ApiTeamCompany,
  type ApiUsage,
} from "./lib/api";
import {
  colorKeyFromCoverUrl,
  mapDocumentDetail,
  mapDocumentListItem,
  mergeDocumentsPreservingDetail,
  mapApiCompanyMember,
  mapFolderToArea,
  mapFoldersToAreas,
  mapMeToUser,
  EMPTY_USER,
} from "./lib/mapArchive";
import {
  calendarEventToCreateBody,
  defaultCalendarRange,
  mapApiCalendarEvent,
  mapDocumentsToDayRecords,
} from "./lib/mapCalendar";
import { AnimatePresence, motion } from "motion/react";
import {
  createCompanyDocument,
  createCompanyFolder,
  createEmptyArea,
  moveDocument,
  resolveAreaSubtitle,
  shareArea,
  removeAreaMember,
  suggestMergedFolderTitle,
  syncAreaFileCounts,
  syncCompanyFolderFileCounts,
} from "./lib/archive";
import { buildStorageStats, buildStorageStatsFromUsage } from "./lib/plans";
import { isProfileTab, navFromPathname, pathForNav } from "./lib/routes";
import { resolveAppSeo } from "./lib/seo";
import { useDocumentSeo } from "./hooks/useDocumentSeo";
import {
  loadCompanyDocuments,
  loadCompanyFolders,
  saveArchive,
  saveCompanyDocuments,
  saveCompanyFolders,
} from "./lib/storage";

type ArchiveLoadState = "pending" | "ready" | "error";

function AppLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const { areaId, tab, documentId, folderId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();

  const activeNav = navFromPathname(location.pathname);
  const selectedAreaId = activeNav === "areas" && areaId ? areaId : null;
  const selectedDocumentId =
    activeNav === "areas" && documentId ? documentId : null;
  const selectedCompanyFolderId =
    activeNav === "folders" && folderId ? folderId : null;
  const selectedCompanyDocumentId =
    activeNav === "folders" && documentId ? documentId : null;
  const searchQuery = searchParams.get("q") ?? "";
  const folderFilter =
    activeNav === "areas" && searchParams.get("filter") === "shared"
      ? "shared"
      : "all";

  const [areasList, setAreasList] = useState<Area[]>([]);
  const [documentsList, setDocumentsList] = useState<Document[]>([]);
  const [userProfile, setUserProfile] = useState<User>(EMPTY_USER);
  const [archiveLoadState, setArchiveLoadState] =
    useState<ArchiveLoadState>("pending");
  /** Bumped on tab resume to re-fetch the open document detail. */
  const [detailRefreshKey, setDetailRefreshKey] = useState(0);
  const [usageMeters, setUsageMeters] = useState<ApiUsage | null>(null);
  const [loadErrorMessage, setLoadErrorMessage] = useState<string | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [workspaceId, setWorkspaceId] = useState<number | null>(null);
  const [teamCompany, setTeamCompany] = useState<ApiTeamCompany | null>(null);
  const [companyMembersList, setCompanyMembersList] = useState<CompanyMember[]>(
    [],
  );
  const [pendingCompanyInvites, setPendingCompanyInvites] = useState(0);
  const [pendingIncomingInvite, setPendingIncomingInvite] =
    useState<ApiNotification | null>(null);
  const [calendarEventList, setCalendarEventList] = useState<CalendarEvent[]>(
    [],
  );
  const [companyDocumentsList, setCompanyDocumentsList] = useState(() =>
    loadCompanyDocuments([]),
  );
  const [companyFoldersList, setCompanyFoldersList] = useState(() =>
    loadCompanyFolders([]),
  );
  const [companyCalendarEventList, setCompanyCalendarEventList] = useState<
    CalendarEvent[]
  >([]);
  const [rootDropActive, setRootDropActive] = useState(false);
  const [folderDropId, setFolderDropId] = useState<string | null>(null);
  const [isEditFolderOpen, setIsEditFolderOpen] = useState(false);
  const [editingAreaId, setEditingAreaId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [mobilePanelOpen, setMobilePanelOpen] = useState(false);
  const [areasCreateAction, setAreasCreateAction] = useState<
    "folder" | "file" | null
  >(null);

  const handleAreasCreateActionHandled = useCallback(() => {
    setAreasCreateAction(null);
  }, []);

  const { draggedId, draggedIdRef, isDragging, startDrag, clearDrag } =
    useDragSession();

  const areas = useMemo(
    () => syncAreaFileCounts(areasList, documentsList),
    [areasList, documentsList],
  );

  const companyFolders = useMemo(
    () =>
      syncCompanyFolderFileCounts(companyFoldersList, companyDocumentsList),
    [companyFoldersList, companyDocumentsList],
  );

  const personalStorageStats = useMemo(() => {
    if (usageMeters) return buildStorageStatsFromUsage(usageMeters);
    return buildStorageStats(userProfile.plan, documentsList.length);
  }, [documentsList.length, usageMeters, userProfile.plan]);

  const teamStorageStats = useMemo(() => {
    const base = usageMeters
      ? buildStorageStatsFromUsage(usageMeters)
      : buildStorageStats(userProfile.plan, companyDocumentsList.length);
    return { ...base, objects: companyDocumentsList.length };
  }, [companyDocumentsList.length, usageMeters, userProfile.plan]);

  const refreshUsageMeters = useCallback(async () => {
    try {
      const usage = await fetchUsage();
      setUsageMeters(usage);
    } catch {
      /* keep last known meters */
    }
  }, []);

  const reloadTeamCompany = useCallback(async () => {
    if (archiveLoadState !== "ready") return;
    try {
      const team = await fetchMyTeamCompany();
      setTeamCompany(team);

      const notifications = await fetchNotifications().catch(() => []);
      const incoming =
        notifications.find(
          (item) =>
            item.kind === "company_invite" && item.invite_status === "pending",
        ) ?? null;
      setPendingIncomingInvite(incoming);

      if (team == null) {
        setCompanyMembersList([]);
        setPendingCompanyInvites(0);
        setCompanyCalendarEventList([]);
        return;
      }

      const [members, pending] = await Promise.all([
        fetchCompanyMembers(team.id),
        team.can_manage
          ? fetchCompanyPendingInviteCount(team.id).catch(() => ({ count: 0 }))
          : Promise.resolve({ count: 0 }),
      ]);
      setCompanyMembersList(members.map(mapApiCompanyMember));
      setPendingCompanyInvites(pending.count);

      const range = defaultCalendarRange();
      const companyEvents = await fetchCalendarEvents(team.workspace_id, {
        scope: "company",
        from: range.from,
        to: range.to,
      });
      setCompanyCalendarEventList(companyEvents.map(mapApiCalendarEvent));
    } catch {
      /* keep current state */
    }
  }, [archiveLoadState]);

  const retryArchiveLoad = useCallback(() => {
    setArchiveLoadState("pending");
    setLoadErrorMessage(null);
    setLoadAttempt((attempt) => attempt + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function loadRemoteArchive() {
      setArchiveLoadState("pending");
      setLoadErrorMessage(null);

      try {
        const me = await fetchMe();
        const workspaces = await fetchWorkspaces();
        if (workspaces.length === 0) {
          throw new Error("Нет доступных рабочих пространств");
        }
        const workspace =
          workspaces.find((item) => item.slug === "default") ?? workspaces[0];
        const range = defaultCalendarRange();
        const team = await fetchMyTeamCompany();
        const [folders, docs, personalEvents, companyEvents] =
          await Promise.all([
            fetchFolders(workspace.id),
            fetchDocuments(workspace.id),
            fetchCalendarEvents(workspace.id, {
              scope: "personal",
              from: range.from,
              to: range.to,
            }),
            team
              ? fetchCalendarEvents(team.workspace_id, {
                  scope: "company",
                  from: range.from,
                  to: range.to,
                })
              : Promise.resolve([]),
          ]);
        if (cancelled) return;

        const invitedFolders = folders.filter(
          (folder) =>
            folder.origin === "invited" &&
            folder.workspace_id !== workspace.id,
        );
        const invitedDocLists = await Promise.all(
          invitedFolders.map((folder) => fetchFolderDocuments(folder.id)),
        );
        if (cancelled) return;

        const allDocs = [
          ...docs,
          ...invitedDocLists.flat().filter(
            (doc) => !docs.some((existing) => existing.id === doc.id),
          ),
        ];

        setWorkspaceId(workspace.id);
        setTeamCompany(team);
        setUserProfile(mapMeToUser(me, EMPTY_USER));
        setAreasList(mapFoldersToAreas(folders, allDocs));
        setDocumentsList(allDocs.map(mapDocumentListItem));
        setCalendarEventList(personalEvents.map(mapApiCalendarEvent));
        setCompanyCalendarEventList(companyEvents.map(mapApiCalendarEvent));
        setArchiveLoadState("ready");
        void fetchUsage()
          .then((usage) => {
            if (!cancelled) setUsageMeters(usage);
          })
          .catch(() => {
            /* optional meters */
          });

        const notifications = await fetchNotifications().catch(() => []);
        if (!cancelled) {
          setPendingIncomingInvite(
            notifications.find(
              (item) =>
                item.kind === "company_invite" &&
                item.invite_status === "pending",
            ) ?? null,
          );
        }

        if (team) {
          try {
            const [members, pending] = await Promise.all([
              fetchCompanyMembers(team.id),
              team.can_manage
                ? fetchCompanyPendingInviteCount(team.id).catch(() => ({
                    count: 0,
                  }))
                : Promise.resolve({ count: 0 }),
            ]);
            if (!cancelled) {
              setCompanyMembersList(members.map(mapApiCompanyMember));
              setPendingCompanyInvites(pending.count);
            }
          } catch {
            if (!cancelled) {
              setCompanyMembersList([]);
              setPendingCompanyInvites(0);
            }
          }
        } else if (!cancelled) {
          setCompanyMembersList([]);
          setPendingCompanyInvites(0);
        }
      } catch (error) {
        if (cancelled) return;
        setWorkspaceId(null);
        setTeamCompany(null);
        setCompanyMembersList([]);
        setPendingCompanyInvites(0);
        setPendingIncomingInvite(null);
        setAreasList([]);
        setDocumentsList([]);
        setCalendarEventList([]);
        setCompanyCalendarEventList([]);
        setUserProfile(EMPTY_USER);
        setArchiveLoadState("error");
        setLoadErrorMessage(
          error instanceof Error
            ? error.message
            : "Не удалось загрузить данные с сервера",
        );
      }
    }

    void loadRemoteArchive();
    return () => {
      cancelled = true;
    };
  }, [loadAttempt]);

  useEffect(() => {
    if (archiveLoadState !== "ready" || !selectedDocumentId) return;
    const numericId = Number(selectedDocumentId);
    if (!Number.isFinite(numericId)) return;

    let cancelled = false;
    let timer: number | null = null;
    let previousStatus: string | undefined;

    const applyDetail = (mapped: Document) => {
      setDocumentsList((current) =>
        current.map((doc) =>
          doc.id === mapped.id
            ? {
                ...doc,
                // Keep prior body if a transient empty detail response arrives.
                transcription: mapped.transcription ?? doc.transcription,
                reportMarkdown: mapped.reportMarkdown ?? doc.reportMarkdown,
                title: mapped.title,
                tag: mapped.tag,
                dateLabel: mapped.dateLabel,
                areaId: mapped.areaId,
                hasReport:
                  mapped.hasReport ||
                  doc.hasReport ||
                  Boolean(
                    (mapped.reportMarkdown ?? doc.reportMarkdown)?.trim(),
                  ),
                apiStatus: mapped.apiStatus,
              }
            : doc,
        ),
      );
      const wasPending =
        previousStatus === "processing" || previousStatus === "uploaded";
      if (wasPending && mapped.apiStatus === "ready") {
        setToastMessage("Отчёт готов");
      }
      previousStatus = mapped.apiStatus;
      return mapped.apiStatus === "processing" || mapped.apiStatus === "uploaded";
    };

    const loadDetail = async () => {
      try {
        const detail = await fetchDocumentDetail(numericId);
        if (cancelled) return;
        const mapped = mapDocumentDetail(detail);
        const shouldPoll = applyDetail(mapped);
        if (shouldPoll && !cancelled) {
          timer = window.setTimeout(() => {
            void loadDetail();
          }, 2500);
        }
      } catch {
        /* keep list item without content */
      }
    };

    void loadDetail();

    return () => {
      cancelled = true;
      if (timer != null) window.clearTimeout(timer);
    };
  }, [archiveLoadState, selectedDocumentId, detailRefreshKey]);

  useEffect(() => {
    if (!selectedCompanyDocumentId) return;
    const numericId = Number(selectedCompanyDocumentId);
    if (!Number.isFinite(numericId)) return;

    let cancelled = false;
    let timer: number | null = null;
    let previousStatus: string | undefined;

    const applyDetail = (mapped: Document) => {
      setCompanyDocumentsList((current) =>
        current.map((doc) =>
          doc.id === mapped.id
            ? {
                ...doc,
                transcription: mapped.transcription ?? doc.transcription,
                reportMarkdown: mapped.reportMarkdown ?? doc.reportMarkdown,
                title: mapped.title,
                tag: mapped.tag,
                dateLabel: mapped.dateLabel,
                hasReport:
                  mapped.hasReport ||
                  doc.hasReport ||
                  Boolean(
                    (mapped.reportMarkdown ?? doc.reportMarkdown)?.trim(),
                  ),
                apiStatus: mapped.apiStatus,
                companyFolderId: doc.companyFolderId,
                areaId: undefined,
              }
            : doc,
        ),
      );
      const wasPending =
        previousStatus === "processing" || previousStatus === "uploaded";
      if (wasPending && mapped.apiStatus === "ready") {
        setToastMessage("Отчёт готов");
      }
      previousStatus = mapped.apiStatus;
      return mapped.apiStatus === "processing" || mapped.apiStatus === "uploaded";
    };

    const loadDetail = async () => {
      try {
        const detail = await fetchDocumentDetail(numericId);
        if (cancelled) return;
        const mapped = mapDocumentDetail(detail);
        const shouldPoll = applyDetail(mapped);
        if (shouldPoll && !cancelled) {
          timer = window.setTimeout(() => {
            void loadDetail();
          }, 2500);
        }
      } catch {
        /* keep list item without content */
      }
    };

    void loadDetail();

    return () => {
      cancelled = true;
      if (timer != null) window.clearTimeout(timer);
    };
  }, [selectedCompanyDocumentId, detailRefreshKey]);

  useEffect(() => {
    if (archiveLoadState !== "ready") return;
    saveArchive(areasList, documentsList);
  }, [archiveLoadState, areasList, documentsList]);

  useEffect(() => {
    saveCompanyDocuments(companyDocumentsList);
  }, [companyDocumentsList]);

  useEffect(() => {
    saveCompanyFolders(companyFoldersList);
  }, [companyFoldersList]);

  useEffect(() => {
    if (archiveLoadState !== "ready") return;
    if (!selectedAreaId) {
      setIsEditFolderOpen(false);
      setEditingAreaId(null);
      return;
    }
    const exists = areasList.some((area) => area.id === selectedAreaId);
    if (!exists) {
      setIsEditFolderOpen(false);
      setEditingAreaId(null);
      navigate("/", { replace: true });
    }
  }, [archiveLoadState, areasList, navigate, selectedAreaId]);

  useEffect(() => {
    if (archiveLoadState !== "ready") return;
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
  }, [
    archiveLoadState,
    documentsList,
    navigate,
    selectedAreaId,
    selectedDocumentId,
  ]);

  useEffect(() => {
    if (!selectedCompanyFolderId) return;
    const exists = companyFolders.some(
      (folder) => folder.id === selectedCompanyFolderId,
    );
    if (!exists) {
      navigate("/company", { replace: true });
    }
  }, [companyFolders, navigate, selectedCompanyFolderId]);

  useEffect(() => {
    if (!selectedCompanyDocumentId) return;
    const doc = companyDocumentsList.find(
      (item) => item.id === selectedCompanyDocumentId,
    );
    if (!doc) {
      navigate(
        selectedCompanyFolderId
          ? `/company/folder/${selectedCompanyFolderId}`
          : "/company",
        { replace: true },
      );
      return;
    }
    if (
      selectedCompanyFolderId &&
      doc.companyFolderId !== selectedCompanyFolderId
    ) {
      if (doc.companyFolderId) {
        navigate(`/company/folder/${doc.companyFolderId}/doc/${doc.id}`, {
          replace: true,
        });
      } else {
        navigate(`/company/doc/${doc.id}`, { replace: true });
      }
      return;
    }
    if (!selectedCompanyFolderId && doc.companyFolderId) {
      navigate(`/company/folder/${doc.companyFolderId}/doc/${doc.id}`, {
        replace: true,
      });
    }
  }, [
    companyDocumentsList,
    navigate,
    selectedCompanyDocumentId,
    selectedCompanyFolderId,
  ]);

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

  const folderFilterQuery = useCallback(() => {
    return folderFilter === "shared" ? "?filter=shared" : "";
  }, [folderFilter]);

  const handleAreaSelect = useCallback(
    (nextAreaId: string | null) => {
      if (!nextAreaId) {
        navigate(areasHomePath());
        return;
      }
      navigate(`/folder/${nextAreaId}${folderFilterQuery()}`);
    },
    [areasHomePath, folderFilterQuery, navigate],
  );

  const handleCreateFolder = useCallback(
    (title: string, subtitle: string, coverUrl?: string) => {
      if (workspaceId == null) {
        const area = createEmptyArea(title, subtitle, coverUrl);
        setAreasList((current) => [...current, area]);
        navigate(`/folder/${area.id}`);
        return;
      }

      void (async () => {
        try {
          const created = await createFolderApi(workspaceId, {
            title: title.trim() || "Новая папка",
            subtitle: subtitle.trim(),
            color_key: coverUrl ? colorKeyFromCoverUrl(coverUrl) : "blue",
          });
          const area = mapFolderToArea(created, []);
          setAreasList((current) => [...current, area]);
          navigate(`/folder/${area.id}`);
          setToastMessage("Папка создана");
        } catch {
          setToastMessage("Не удалось создать папку");
        }
      })();
    },
    [navigate, workspaceId],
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
    const area = areasList.find((item) => item.id === areaId);
    if (!area) return;
    const nextPinned = !area.pinned;
    setAreasList((current) =>
      current.map((item) =>
        item.id === areaId ? { ...item, pinned: nextPinned } : item,
      ),
    );
    const folderId = Number(areaId);
    if (!Number.isFinite(folderId)) return;
    void setFolderPin(folderId, nextPinned).catch(() => {
      setAreasList((current) =>
        current.map((item) =>
          item.id === areaId ? { ...item, pinned: !nextPinned } : item,
        ),
      );
      setToastMessage("Не удалось изменить закрепление папки");
    });
  }, [areasList]);

  const handleTogglePinDocument = useCallback((documentId: string) => {
    const doc = documentsList.find((item) => item.id === documentId);
    if (!doc) return;
    const nextPinned = !doc.pinned;
    setDocumentsList((current) =>
      current.map((item) =>
        item.id === documentId ? { ...item, pinned: nextPinned } : item,
      ),
    );
    const numericId = Number(documentId);
    if (!Number.isFinite(numericId)) return;
    void setDocumentPin(numericId, nextPinned).catch(() => {
      setDocumentsList((current) =>
        current.map((item) =>
          item.id === documentId ? { ...item, pinned: !nextPinned } : item,
        ),
      );
      setToastMessage("Не удалось изменить закрепление файла");
    });
  }, [documentsList]);

  const handleDeleteFolder = useCallback(
    async (deleteAreaId: string, mode: "delete" | "leave" = "delete") => {
      const area = areasList.find((item) => item.id === deleteAreaId);
      const folderId = Number(deleteAreaId);
      const shouldLeave = mode === "leave" || area?.origin === "invited";

      if (shouldLeave) {
        if (Number.isFinite(folderId)) {
          try {
            await leaveFolder(folderId);
          } catch {
            setToastMessage("Не удалось покинуть папку");
            return;
          }
        }
      } else if (Number.isFinite(folderId)) {
        try {
          await deleteFolderApi(folderId);
        } catch {
          setToastMessage("Не удалось удалить папку");
          return;
        }
      }

      setAreasList((current) => current.filter((item) => item.id !== deleteAreaId));
      setDocumentsList((current) =>
        current.map((doc) =>
          doc.areaId === deleteAreaId ? { ...doc, areaId: undefined } : doc,
        ),
      );
      if (selectedAreaId === deleteAreaId) {
        navigate(areasHomePath());
      }
    },
    [areasHomePath, areasList, navigate, selectedAreaId],
  );

  const refreshFolderFromApi = useCallback(
    async (folderId: number) => {
      if (workspaceId == null) return;
      const folders = await fetchFolders(workspaceId);
      const folder = folders.find((item) => item.id === folderId);
      if (!folder) {
        setAreasList((current) =>
          current.filter((area) => area.id !== String(folderId)),
        );
        setDocumentsList((current) =>
          current.filter((doc) => doc.areaId !== String(folderId)),
        );
        if (selectedAreaId === String(folderId)) {
          navigate(areasHomePath());
        }
        return;
      }
      setAreasList((current) => {
        const index = current.findIndex((area) => area.id === String(folderId));
        const mapped = mapFolderToArea(
          folder,
          [],
          index >= 0 ? index : current.length,
        );
        // Keep file count / preview from existing area if present
        const existing = index >= 0 ? current[index] : null;
        const nextArea: typeof mapped = existing
          ? {
              ...mapped,
              fileCount: existing.fileCount,
              previewDocs: existing.previewDocs,
              pinned: mapped.pinned,
            }
          : mapped;
        if (index < 0) return [...current, nextArea];
        return current.map((area, i) => (i === index ? nextArea : area));
      });
    },
    [areasHomePath, navigate, selectedAreaId, workspaceId],
  );

  const [notificationEvent, setNotificationEvent] = useState({
    seq: 0,
    notificationId: 0,
  });

  const handleNotificationCreated = useCallback((notificationId: number) => {
    setNotificationEvent({ seq: Date.now(), notificationId });
    void fetchNotifications()
      .then((notifications) => {
        setPendingIncomingInvite(
          notifications.find(
            (item) =>
              item.kind === "company_invite" &&
              item.invite_status === "pending",
          ) ?? null,
        );
      })
      .catch(() => {
        /* keep current banner */
      });
  }, []);

  useRealtimeEvents(true, (event) => {
    if (event.type === "session.revoked") {
      if (getSessionId() === event.payload.session_id) {
        void logoutSession();
      }
      return;
    }
    if (event.type === "session.revoked_others") {
      const currentSessionId = getSessionId();
      if (
        currentSessionId != null &&
        currentSessionId !== event.payload.keep_session_id
      ) {
        void logoutSession();
      }
      return;
    }
    if (event.type === "folder.members_changed") {
      void refreshFolderFromApi(event.payload.folder_id);
      return;
    }
    if (event.type === "folder.pin_changed") {
      const folderId = String(event.payload.folder_id);
      setAreasList((current) =>
        current.map((area) =>
          area.id === folderId
            ? { ...area, pinned: event.payload.pinned }
            : area,
        ),
      );
      return;
    }
    if (event.type === "document.pin_changed") {
      const documentId = String(event.payload.document_id);
      setDocumentsList((current) =>
        current.map((doc) =>
          doc.id === documentId
            ? { ...doc, pinned: event.payload.pinned }
            : doc,
        ),
      );
      return;
    }
    if (event.type === "notification.created") {
      handleNotificationCreated(event.payload.notification_id);
    }
  });

  const reloadFoldersAfterInvite = useCallback(async () => {
    if (workspaceId == null) return;
    try {
      const folders = await fetchFolders(workspaceId);
      const invitedFolders = folders.filter(
        (folder) =>
          folder.origin === "invited" && folder.workspace_id !== workspaceId,
      );
      const invitedDocLists = await Promise.all(
        invitedFolders.map((folder) => fetchFolderDocuments(folder.id)),
      );
      const docs = await fetchDocuments(workspaceId);
      const allDocs = [
        ...docs,
        ...invitedDocLists
          .flat()
          .filter((doc) => !docs.some((existing) => existing.id === doc.id)),
      ];
      setAreasList(mapFoldersToAreas(folders, allDocs));
      setDocumentsList((current) =>
        mergeDocumentsPreservingDetail(
          current,
          allDocs.map(mapDocumentListItem),
        ),
      );
      if (teamCompany != null) {
        try {
          const pending = await fetchCompanyPendingInviteCount(teamCompany.id);
          setPendingCompanyInvites(pending.count);
        } catch {
          /* keep */
        }
      }
    } catch {
      /* ignore */
    }
  }, [teamCompany, workspaceId]);

  const handleAppResume = useCallback(() => {
    if (archiveLoadState !== "ready") return;
    setNotificationEvent({ seq: Date.now(), notificationId: 0 });
    void reloadFoldersAfterInvite();
    void reloadTeamCompany();
    void refreshUsageMeters();
    // Re-fetch open document detail in case list merge had nothing to preserve.
    setDetailRefreshKey((key) => key + 1);
  }, [
    archiveLoadState,
    refreshUsageMeters,
    reloadFoldersAfterInvite,
    reloadTeamCompany,
  ]);

  useAppResume(handleAppResume);

  const inviteDeepLinkKey = useRef<string | null>(null);
  useEffect(() => {
    if (archiveLoadState !== "ready") return;
    const inviteRaw = searchParams.get("invite");
    const action = searchParams.get("action");
    if (!inviteRaw || (action !== "accept" && action !== "decline")) return;

    const key = `${inviteRaw}:${action}`;
    if (inviteDeepLinkKey.current === key) return;
    inviteDeepLinkKey.current = key;

    const notificationId = Number(inviteRaw);
    if (!Number.isFinite(notificationId)) return;

    void (async () => {
      try {
        if (action === "accept") {
          await acceptNotification(notificationId);
          setToastMessage("Приглашение принято");
          await reloadFoldersAfterInvite();
          await reloadTeamCompany();
        } else {
          await declineNotification(notificationId);
          setToastMessage("Приглашение отклонено");
        }
      } catch {
        setToastMessage("Не удалось обработать приглашение");
      } finally {
        const next = new URLSearchParams(searchParams);
        next.delete("invite");
        next.delete("action");
        setSearchParams(next, { replace: true });
      }
    })();
  }, [
    archiveLoadState,
    reloadFoldersAfterInvite,
    reloadTeamCompany,
    searchParams,
    setSearchParams,
  ]);

  const handleShareFolder = useCallback(
    (shareAreaId: string, userId: number, displayName: string) => {
      if (workspaceId == null) {
        setAreasList((current) =>
          current.map((area) =>
            area.id === shareAreaId ? shareArea(area, displayName) : area,
          ),
        );
        return;
      }

      const folderId = Number(shareAreaId);
      if (!Number.isFinite(folderId)) {
        setToastMessage("Не удалось пригласить участника");
        return;
      }

      void (async () => {
        try {
          await inviteFolderMember(folderId, userId);
          setToastMessage(`Приглашение отправлено: ${displayName}`);
        } catch (error) {
          const message =
            error instanceof Error ? error.message : "Не удалось пригласить";
          setToastMessage(message);
        }
      })();
    },
    [workspaceId],
  );

  const handleRemoveMember = useCallback(
    (areaId: string, memberId: string) => {
      if (workspaceId == null) {
        setAreasList((current) =>
          current.map((area) =>
            area.id === areaId ? removeAreaMember(area, memberId) : area,
          ),
        );
        setToastMessage("Участник удалён");
        return;
      }

      const folderId = Number(areaId);
      const userId = Number(memberId);
      if (!Number.isFinite(folderId) || !Number.isFinite(userId)) {
        setToastMessage("Не удалось удалить участника");
        return;
      }

      void (async () => {
        try {
          await removeFolderMember(folderId, userId);
          await refreshFolderFromApi(folderId);
          setToastMessage("Участник удалён");
        } catch (error) {
          const message =
            error instanceof Error ? error.message : "Не удалось удалить";
          setToastMessage(message);
        }
      })();
    },
    [refreshFolderFromApi, workspaceId],
  );
  const calendarDayRecords = useMemo(
    () => mapDocumentsToDayRecords(documentsList),
    [documentsList],
  );

  const handleCreateCalendarEvent = useCallback(
    (event: CalendarEvent, scope: "personal" | "company" = "personal") => {
      const applyLocal = (created: CalendarEvent) => {
        if (scope === "company") {
          setCompanyCalendarEventList((current) => [...current, created]);
        } else {
          setCalendarEventList((current) => [...current, created]);
        }
        setToastMessage("Событие создано");
      };

      if (workspaceId == null) {
        applyLocal({ ...event, scope });
        return;
      }

      void (async () => {
        try {
          const created = await createCalendarEventApi(
            workspaceId,
            calendarEventToCreateBody(event, scope),
          );
          applyLocal(mapApiCalendarEvent(created));
        } catch {
          setToastMessage("Не удалось создать событие");
        }
      })();
    },
    [workspaceId],
  );

  const handleUpdateCalendarEvent = useCallback(
    (event: CalendarEvent, scope: "personal" | "company" = "personal") => {
      const applyLocal = (updated: CalendarEvent) => {
        const setter =
          scope === "company"
            ? setCompanyCalendarEventList
            : setCalendarEventList;
        setter((current) => {
          const exists = current.some((item) => item.id === updated.id);
          if (!exists) return [...current, updated];
          return current.map((item) =>
            item.id === updated.id ? updated : item,
          );
        });
        setToastMessage("Событие обновлено");
      };

      if (workspaceId == null) {
        applyLocal({ ...event, scope });
        return;
      }

      const numericId = Number(event.id);
      if (!Number.isFinite(numericId)) {
        setToastMessage("Не удалось обновить событие");
        return;
      }

      void (async () => {
        try {
          const body = calendarEventToCreateBody(event, scope);
          const updated = await updateCalendarEventApi(numericId, {
            scope: body.scope,
            title: body.title,
            description: body.description,
            starts_at: body.starts_at,
            ends_at: body.ends_at,
            status: body.status,
          });
          applyLocal(mapApiCalendarEvent(updated));
        } catch {
          setToastMessage("Не удалось обновить событие");
        }
      })();
    },
    [workspaceId],
  );

  const handleDeleteCalendarEvent = useCallback(
    (eventId: string, scope: "personal" | "company" = "personal") => {
      const applyLocal = () => {
        const setter =
          scope === "company"
            ? setCompanyCalendarEventList
            : setCalendarEventList;
        setter((current) => current.filter((item) => item.id !== eventId));
        setToastMessage("Событие удалено");
      };

      if (workspaceId == null) {
        applyLocal();
        return;
      }

      const numericId = Number(eventId);
      if (!Number.isFinite(numericId)) {
        applyLocal();
        return;
      }

      void (async () => {
        try {
          await deleteCalendarEventApi(numericId);
          applyLocal();
        } catch {
          setToastMessage("Не удалось удалить событие");
        }
      })();
    },
    [workspaceId],
  );

  const openCalendarDayRecord = useCallback(
    (record: CalendarDayRecord) => {
      if (record.areaId) {
        navigate(`/folder/${record.areaId}/doc/${record.documentId}`);
        return;
      }
      navigate(`/doc/${record.documentId}`);
    },
    [navigate],
  );

  const handleUpdateFolder = useCallback(
    (payload: { title: string; subtitle: string; coverUrl: string }) => {
      const targetId = editingAreaId ?? selectedAreaId;
      if (!targetId) return;

      const previous = areasList.find((area) => area.id === targetId);
      if (!previous) return;
      if (previous.origin === "invited") {
        setToastMessage("Нет прав на редактирование папки");
        return;
      }

      const customSubtitle = payload.subtitle.trim();
      const optimistic: typeof previous = {
        ...previous,
        title: payload.title,
        customSubtitle,
        subtitle: resolveAreaSubtitle({
          ...previous,
          customSubtitle,
        }),
        coverUrl: payload.coverUrl,
      };
      setAreasList((current) =>
        current.map((area) => (area.id === targetId ? optimistic : area)),
      );
      setIsEditFolderOpen(false);
      setEditingAreaId(null);

      const numericId = Number(targetId);
      if (!Number.isFinite(numericId) || workspaceId == null) {
        setToastMessage("Папка обновлена");
        return;
      }

      void (async () => {
        try {
          const updated = await updateFolderApi(numericId, {
            title: payload.title,
            subtitle: customSubtitle,
            color_key: colorKeyFromCoverUrl(payload.coverUrl),
          });
          setAreasList((current) => {
            const index = current.findIndex((area) => area.id === targetId);
            const mapped = mapFolderToArea(
              updated,
              [],
              index >= 0 ? index : 0,
            );
            return current.map((area) =>
              area.id === targetId
                ? {
                    ...mapped,
                    fileCount: area.fileCount,
                    previewDocs: area.previewDocs,
                    subtitle: resolveAreaSubtitle({
                      ...mapped,
                      fileCount: area.fileCount,
                    }),
                  }
                : area,
            );
          });
          setToastMessage("Папка обновлена");
        } catch {
          setAreasList((current) =>
            current.map((area) => (area.id === targetId ? previous : area)),
          );
          setToastMessage("Не удалось обновить папку");
        }
      })();
    },
    [areasList, editingAreaId, selectedAreaId, workspaceId],
  );

  const openEditFolder = useCallback((areaId: string) => {
    setEditingAreaId(areaId);
    setIsEditFolderOpen(true);
  }, []);

  const editingArea = useMemo(
    () =>
      areas.find((area) => area.id === (editingAreaId ?? selectedAreaId)) ??
      null,
    [areas, editingAreaId, selectedAreaId],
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
    async (
      title: string,
      targetAreaId: string | null,
      _tag: DocumentTag,
      file?: File,
      options?: { onUploadProgress?: (percent: number) => void },
    ) => {
      if (workspaceId == null) {
        setToastMessage("Нет рабочего пространства");
        throw new Error("Нет рабочего пространства");
      }
      if (!file) {
        setToastMessage("Добавьте аудио или видео файл");
        throw new Error("Нужен файл");
      }
      const folderId =
        targetAreaId != null && Number.isFinite(Number(targetAreaId))
          ? Number(targetAreaId)
          : null;
      try {
        const created = await createDocumentApi(
          workspaceId,
          {
            title,
            audio: file,
            folderId,
          },
          { onUploadProgress: options?.onUploadProgress },
        );
        const mapped = mapDocumentDetail(created);
        setDocumentsList((current) => [mapped, ...current]);
        void refreshUsageMeters();
        const qs = folderFilterQuery();
        if (mapped.areaId) {
          navigate(`/folder/${mapped.areaId}/doc/${mapped.id}${qs}`);
        } else {
          navigate(`/doc/${mapped.id}${qs}`);
        }
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Не удалось загрузить файл";
        setToastMessage(message);
        throw error instanceof Error ? error : new Error(message);
      }
    },
    [folderFilterQuery, navigate, refreshUsageMeters, workspaceId],
  );

  const handleDeleteFile = useCallback(
    async (deleteDocumentId: string) => {
      const numericId = Number(deleteDocumentId);
      if (!Number.isFinite(numericId)) {
        setToastMessage("Не удалось удалить файл");
        throw new Error("Некорректный id документа");
      }

      const removed = documentsList.find((doc) => doc.id === deleteDocumentId);
      if (!removed) return;

      const wasOpen = selectedDocumentId === deleteDocumentId;
      setDocumentsList((current) =>
        current.filter((doc) => doc.id !== deleteDocumentId),
      );
      if (wasOpen) {
        if (selectedAreaId) {
          navigate(`/folder/${selectedAreaId}${folderFilterQuery()}`);
        } else {
          navigate(areasHomePath());
        }
      }

      try {
        await deleteDocumentApi(numericId);
        void refreshUsageMeters();
      } catch (error) {
        setDocumentsList((current) => {
          if (current.some((doc) => doc.id === removed.id)) return current;
          return [removed, ...current];
        });
        if (wasOpen) {
          const qs = folderFilterQuery();
          if (removed.areaId) {
            navigate(`/folder/${removed.areaId}/doc/${removed.id}${qs}`);
          } else {
            navigate(`/doc/${removed.id}${qs}`);
          }
        }
        const message =
          error instanceof Error ? error.message : "Не удалось удалить файл";
        setToastMessage(message);
        throw error instanceof Error ? error : new Error(message);
      }
    },
    [
      areasHomePath,
      documentsList,
      folderFilterQuery,
      navigate,
      refreshUsageMeters,
      selectedAreaId,
      selectedDocumentId,
    ],
  );

  const handleOpenDocument = useCallback(
    (openDocumentId: string) => {
      const doc = documentsList.find((item) => item.id === openDocumentId);
      if (!doc) return;
      const qs = folderFilterQuery();
      if (doc.areaId) {
        navigate(`/folder/${doc.areaId}/doc/${doc.id}${qs}`);
        return;
      }
      navigate(`/doc/${doc.id}${qs}`);
    },
    [documentsList, folderFilterQuery, navigate],
  );

  const handleCloseDocument = useCallback(() => {
    if (selectedAreaId) {
      navigate(`/folder/${selectedAreaId}${folderFilterQuery()}`);
      return;
    }
    navigate(areasHomePath());
  }, [areasHomePath, folderFilterQuery, navigate, selectedAreaId]);

  const handleUpdateDocumentReport = useCallback(
    (updateDocumentId: string, reportMarkdown: string) => {
      const doc = documentsList.find((item) => item.id === updateDocumentId);
      if (!doc) return;
      if (doc.areaId) {
        const area = areasList.find((item) => item.id === doc.areaId);
        if (area?.origin === "invited") return;
      }
      setDocumentsList((current) =>
        current.map((item) =>
          item.id === updateDocumentId ? { ...item, reportMarkdown } : item,
        ),
      );
      setToastMessage("Отчёт обновлён");
    },
    [areasList, documentsList],
  );

  const handleRenameDocumentTitle = useCallback(
    async (documentId: string, title: string) => {
      const doc = documentsList.find((item) => item.id === documentId);
      if (!doc) return;
      if (doc.areaId) {
        const area = areasList.find((item) => item.id === doc.areaId);
        if (area?.origin === "invited") {
          throw new Error("Нет прав на переименование");
        }
      }
      const numericId = Number(documentId);
      if (!Number.isFinite(numericId)) {
        throw new Error("Некорректный файл");
      }
      const previousTitle = doc.title;
      setDocumentsList((current) =>
        current.map((item) =>
          item.id === documentId ? { ...item, title } : item,
        ),
      );
      try {
        const updated = await renameDocumentApi(numericId, title);
        setDocumentsList((current) =>
          current.map((item) =>
            item.id === documentId
              ? { ...item, title: updated.title || title }
              : item,
          ),
        );
        setToastMessage("Название обновлено");
      } catch (error) {
        setDocumentsList((current) =>
          current.map((item) =>
            item.id === documentId ? { ...item, title: previousTitle } : item,
          ),
        );
        setToastMessage("Не удалось переименовать файл");
        throw error;
      }
    },
    [areasList, documentsList],
  );

  const handleCompanyFolderSelect = useCallback(
    (openFolderId: string) => {
      navigate(`/company/folder/${openFolderId}`);
    },
    [navigate],
  );

  const handleCompanyNavigateHome = useCallback(() => {
    navigate("/company");
  }, [navigate]);

  const handleCreateCompanyFolder = useCallback(
    (title: string, teamLabel: string, coverUrl?: string) => {
      const folder = createCompanyFolder(title, teamLabel, coverUrl);
      setCompanyFoldersList((current) => [...current, folder]);
      setToastMessage("Папка компании создана");
      navigate(`/company/folder/${folder.id}`);
    },
    [navigate],
  );

  const handleOpenCompanyDocument = useCallback(
    (openDocumentId: string) => {
      const doc = companyDocumentsList.find(
        (item) => item.id === openDocumentId,
      );
      if (!doc) return;
      if (doc.companyFolderId) {
        navigate(`/company/folder/${doc.companyFolderId}/doc/${doc.id}`);
        return;
      }
      navigate(`/company/doc/${doc.id}`);
    },
    [companyDocumentsList, navigate],
  );

  const handleCloseCompanyDocument = useCallback(() => {
    if (selectedCompanyFolderId) {
      navigate(`/company/folder/${selectedCompanyFolderId}`);
      return;
    }
    navigate("/company");
  }, [navigate, selectedCompanyFolderId]);

  const handleAddCompanyFile = useCallback(
    async (
      title: string,
      targetFolderId: string | null,
      _tag: DocumentTag,
      file?: File,
      options?: { onUploadProgress?: (percent: number) => void },
    ) => {
      const companyWorkspaceId = teamCompany?.workspace_id ?? null;
      if (companyWorkspaceId == null || !file) {
        // Fallback: local-only company archive when no API workspace / file.
        setCompanyDocumentsList((current) => [
          ...current,
          createCompanyDocument(title, targetFolderId, _tag),
        ]);
        return;
      }
      const folderId =
        targetFolderId != null && Number.isFinite(Number(targetFolderId))
          ? Number(targetFolderId)
          : null;
      try {
        const created = await createDocumentApi(
          companyWorkspaceId,
          {
            title,
            audio: file,
            folderId,
          },
          { onUploadProgress: options?.onUploadProgress },
        );
        const mapped = mapDocumentDetail(created);
        setCompanyDocumentsList((current) => [
          {
            ...mapped,
            companyFolderId: targetFolderId ?? undefined,
            areaId: undefined,
          },
          ...current,
        ]);
        void refreshUsageMeters();
        if (targetFolderId) {
          navigate(`/company/folder/${targetFolderId}/doc/${mapped.id}`);
        } else {
          navigate(`/company/doc/${mapped.id}`);
        }
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Не удалось загрузить файл";
        setToastMessage(message);
        throw error instanceof Error ? error : new Error(message);
      }
    },
    [navigate, refreshUsageMeters, teamCompany],
  );

  const handleDeleteCompanyFile = useCallback(
    async (deleteDocumentId: string) => {
      const numericId = Number(deleteDocumentId);
      const removed = companyDocumentsList.find(
        (doc) => doc.id === deleteDocumentId,
      );
      if (!removed) return;

      const wasOpen = selectedCompanyDocumentId === deleteDocumentId;
      setCompanyDocumentsList((current) =>
        current.filter((doc) => doc.id !== deleteDocumentId),
      );
      if (wasOpen) {
        navigate(
          selectedCompanyFolderId
            ? `/company/folder/${selectedCompanyFolderId}`
            : "/company",
        );
      }

      // Local-only company docs (non-numeric ids) stay removed from UI only.
      if (!Number.isFinite(numericId)) {
        return;
      }

      try {
        await deleteDocumentApi(numericId);
        void refreshUsageMeters();
      } catch (error) {
        setCompanyDocumentsList((current) => {
          if (current.some((doc) => doc.id === removed.id)) return current;
          return [removed, ...current];
        });
        if (wasOpen) {
          if (removed.companyFolderId) {
            navigate(
              `/company/folder/${removed.companyFolderId}/doc/${removed.id}`,
            );
          } else {
            navigate(`/company/doc/${removed.id}`);
          }
        }
        const message =
          error instanceof Error ? error.message : "Не удалось удалить файл";
        setToastMessage(message);
        throw error instanceof Error ? error : new Error(message);
      }
    },
    [
      companyDocumentsList,
      navigate,
      refreshUsageMeters,
      selectedCompanyDocumentId,
      selectedCompanyFolderId,
    ],
  );

  const handleTogglePinCompanyDocument = useCallback(
    (toggleDocumentId: string) => {
      setCompanyDocumentsList((current) =>
        current.map((doc) =>
          doc.id === toggleDocumentId
            ? { ...doc, pinned: !doc.pinned }
            : doc,
        ),
      );
    },
    [],
  );

  const handleUpdateCompanyDocumentReport = useCallback(
    (updateDocumentId: string, reportMarkdown: string) => {
      setCompanyDocumentsList((current) =>
        current.map((doc) =>
          doc.id === updateDocumentId ? { ...doc, reportMarkdown } : doc,
        ),
      );
      setToastMessage("Отчёт обновлён");
    },
    [],
  );

  const handleRenameCompanyDocumentTitle = useCallback(
    async (documentId: string, title: string) => {
      const doc = companyDocumentsList.find((item) => item.id === documentId);
      if (!doc) return;
      const numericId = Number(documentId);
      if (!Number.isFinite(numericId)) {
        throw new Error("Некорректный файл");
      }
      const previousTitle = doc.title;
      setCompanyDocumentsList((current) =>
        current.map((item) =>
          item.id === documentId ? { ...item, title } : item,
        ),
      );
      try {
        const updated = await renameDocumentApi(numericId, title);
        setCompanyDocumentsList((current) =>
          current.map((item) =>
            item.id === documentId
              ? { ...item, title: updated.title || title }
              : item,
          ),
        );
        setToastMessage("Название обновлено");
      } catch (error) {
        setCompanyDocumentsList((current) =>
          current.map((item) =>
            item.id === documentId ? { ...item, title: previousTitle } : item,
          ),
        );
        setToastMessage("Не удалось переименовать файл");
        throw error;
      }
    },
    [companyDocumentsList],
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

      if (currentAreaId) {
        const source = areasList.find((area) => area.id === currentAreaId);
        if (source?.origin === "invited") return;
      }
      if (targetAreaId) {
        const target = areasList.find((area) => area.id === targetAreaId);
        if (target?.origin === "invited") return;
      }

      const numericId = Number(documentId);
      const targetFolderId =
        targetAreaId == null ? null : Number(targetAreaId);
      if (
        !Number.isFinite(numericId) ||
        (targetAreaId != null && !Number.isFinite(targetFolderId))
      ) {
        return;
      }

      setDocumentsList((current) => moveDocument(current, documentId, targetAreaId));

      void moveDocumentApi(numericId, targetFolderId).catch(() => {
        setDocumentsList((current) =>
          moveDocument(current, documentId, currentAreaId),
        );
        setToastMessage("Не удалось переместить файл");
      });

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

  const selectedCompanyDocument = useMemo(
    () =>
      selectedCompanyDocumentId
        ? (companyDocumentsList.find(
            (doc) => doc.id === selectedCompanyDocumentId,
          ) ?? null)
        : null,
    [companyDocumentsList, selectedCompanyDocumentId],
  );

  const documentChatDocuments = useMemo(() => {
    if (selectedDocument) return [selectedDocument];
    if (selectedAreaId) {
      return documentsList.filter((doc) => doc.areaId === selectedAreaId);
    }
    return [];
  }, [documentsList, selectedAreaId, selectedDocument]);

  const companyDocumentChatDocuments = useMemo(() => {
    if (selectedCompanyDocument) return [selectedCompanyDocument];
    if (selectedCompanyFolderId) {
      return companyDocumentsList.filter(
        (doc) => doc.companyFolderId === selectedCompanyFolderId,
      );
    }
    return [];
  }, [
    companyDocumentsList,
    selectedCompanyDocument,
    selectedCompanyFolderId,
  ]);

  const rightPanelVariant = useMemo<
    "default" | "company" | "calendar" | "document"
  >(() => {
    if (activeNav === "folders") {
      return selectedCompanyFolderId || selectedCompanyDocumentId
        ? "document"
        : "company";
    }
    if (activeNav === "calendar") return "calendar";
    if (
      activeNav === "areas" &&
      (selectedDocumentId || selectedAreaId)
    ) {
      return "document";
    }
    return "default";
  }, [
    activeNav,
    selectedAreaId,
    selectedDocumentId,
    selectedCompanyFolderId,
    selectedCompanyDocumentId,
  ]);

  useDocumentSeo(
    resolveAppSeo(location.pathname, {
      aiChat: rightPanelVariant === "document",
    }),
  );

  const documentChatHistoryKey = useMemo(() => {
    if (activeNav === "folders") {
      if (selectedCompanyDocumentId) {
        return `file:${selectedCompanyDocumentId}`;
      }
      if (selectedCompanyFolderId) {
        return `company-folder:${selectedCompanyFolderId}`;
      }
      return null;
    }
    if (activeNav === "areas") {
      if (selectedDocumentId) return `file:${selectedDocumentId}`;
      if (selectedAreaId) return `folder:${selectedAreaId}`;
    }
    return null;
  }, [
    activeNav,
    selectedAreaId,
    selectedDocumentId,
    selectedCompanyDocumentId,
    selectedCompanyFolderId,
  ]);

  const calendarChatHistoryKey = useMemo(() => {
    if (workspaceId == null) return null;
    return `calendar:${workspaceId}`;
  }, [workspaceId]);

  const documentChatApi = useMemo(() => {
    if (workspaceId == null && activeNav === "areas") {
      return {
        scopeType: null as "document" | "folder" | null,
        scopeId: null as number | null,
      };
    }
    if (activeNav === "folders") {
      if (selectedCompanyDocumentId) {
        const id = Number(selectedCompanyDocumentId);
        return {
          scopeType: Number.isFinite(id) ? ("document" as const) : null,
          scopeId: Number.isFinite(id) ? id : null,
        };
      }
      if (selectedCompanyFolderId) {
        const id = Number(selectedCompanyFolderId);
        return {
          scopeType: Number.isFinite(id) ? ("folder" as const) : null,
          scopeId: Number.isFinite(id) ? id : null,
        };
      }
      return { scopeType: null, scopeId: null };
    }
    if (activeNav !== "areas") {
      return { scopeType: null, scopeId: null };
    }
    if (selectedDocumentId) {
      const id = Number(selectedDocumentId);
      return {
        scopeType: Number.isFinite(id) ? ("document" as const) : null,
        scopeId: Number.isFinite(id) ? id : null,
      };
    }
    if (selectedAreaId) {
      const id = Number(selectedAreaId);
      return {
        scopeType: Number.isFinite(id) ? ("folder" as const) : null,
        scopeId: Number.isFinite(id) ? id : null,
      };
    }
    return { scopeType: null, scopeId: null };
  }, [
    workspaceId,
    activeNav,
    selectedDocumentId,
    selectedAreaId,
    selectedCompanyDocumentId,
    selectedCompanyFolderId,
  ]);

  /** Prefer entity workspace (invited folders live in the owner's workspace). */
  const documentChatWorkspaceId = useMemo(() => {
    if (activeNav === "folders") {
      if (selectedCompanyDocumentId) {
        const doc = companyDocumentsList.find(
          (item) => item.id === selectedCompanyDocumentId,
        );
        if (doc?.workspaceId != null) return doc.workspaceId;
      }
      return teamCompany?.workspace_id ?? null;
    }
    if (activeNav !== "areas") return null;
    if (selectedDocumentId) {
      const doc = documentsList.find((item) => item.id === selectedDocumentId);
      if (doc?.workspaceId != null) return doc.workspaceId;
      if (doc?.areaId) {
        const area = areas.find((item) => item.id === doc.areaId);
        if (area?.workspaceId != null) return area.workspaceId;
      }
    }
    if (selectedAreaId) {
      const area = areas.find((item) => item.id === selectedAreaId);
      if (area?.workspaceId != null) return area.workspaceId;
    }
    return workspaceId;
  }, [
    activeNav,
    selectedDocumentId,
    selectedAreaId,
    selectedCompanyDocumentId,
    documentsList,
    companyDocumentsList,
    areas,
    workspaceId,
    teamCompany?.workspace_id,
  ]);

  const mobilePanelTitle = useMemo(() => {
    switch (rightPanelVariant) {
      case "calendar":
        return "ИИ-календарь";
      case "document":
        return "ИИ-чат";
      case "company":
        return "Компания";
      default:
        return "Обзор";
    }
  }, [rightPanelVariant]);

  /** FAB для ИИ-чата (файл/папка) и календаря на <lg */
  const showMobileChatFab =
    rightPanelVariant === "document" || rightPanelVariant === "calendar";

  useEffect(() => {
    setMobilePanelOpen(false);
  }, [
    activeNav,
    selectedAreaId,
    selectedDocumentId,
    selectedCompanyFolderId,
    selectedCompanyDocumentId,
  ]);

  const handleCreateTeamCompany = useCallback(
    async (payload: {
      name: string;
      description?: string;
      logoUrl?: string;
    }) => {
      const created = await createTeamCompany({
        name: payload.name,
        description: payload.description ?? null,
        logo_url: payload.logoUrl ?? null,
      });
      setTeamCompany(created);
      await reloadTeamCompany();
      setToastMessage(`Компания «${created.name}» создана`);
    },
    [reloadTeamCompany],
  );

  const handleCompanyInviteSent = useCallback(() => {
    setToastMessage("Приглашение отправлено");
    void reloadTeamCompany();
  }, [reloadTeamCompany]);

  const handleNavigateHome = useCallback(() => {
    navigate(areasHomePath());
  }, [areasHomePath, navigate]);

  const mainContent = () => {
    switch (activeNav) {
      case "areas":
        if (selectedDocument) {
          const docArea = selectedDocument.areaId
            ? areas.find((area) => area.id === selectedDocument.areaId)
            : null;
          const folderTitle = docArea?.title ?? null;
          return (
            <DocumentView
              document={selectedDocument}
              folderTitle={folderTitle}
              canEditReport={docArea?.origin !== "invited"}
              onBack={handleCloseDocument}
              onUpdateReport={(reportMarkdown) =>
                handleUpdateDocumentReport(selectedDocument.id, reportMarkdown)
              }
              onRenameTitle={(title) =>
                handleRenameDocumentTitle(selectedDocument.id, title)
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
            onEditFolder={openEditFolder}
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
            createActionRequest={areasCreateAction}
            onCreateActionHandled={handleAreasCreateActionHandled}
            maxUploadMb={usageMeters?.limits?.max_upload_mb}
          />
        );
      case "folders":
        if (!teamCompany) {
          return (
            <CompanyEmptyView
              userPlan={userProfile.plan}
              pendingInvite={pendingIncomingInvite}
              onCreateCompany={handleCreateTeamCompany}
              onCreated={() => {
                void reloadTeamCompany();
              }}
            />
          );
        }
        if (selectedCompanyDocument) {
          const folderTitle = selectedCompanyDocument.companyFolderId
            ? (companyFolders.find(
                (folder) =>
                  folder.id === selectedCompanyDocument.companyFolderId,
              )?.title ?? null)
            : null;
          return (
            <DocumentView
              document={selectedCompanyDocument}
              folderTitle={folderTitle}
              tone="company"
              onBack={handleCloseCompanyDocument}
              onUpdateReport={(reportMarkdown) =>
                handleUpdateCompanyDocumentReport(
                  selectedCompanyDocument.id,
                  reportMarkdown,
                )
              }
              onRenameTitle={(title) =>
                handleRenameCompanyDocumentTitle(
                  selectedCompanyDocument.id,
                  title,
                )
              }
            />
          );
        }
        return (
          <CompanyView
            companyName={teamCompany.name}
            memberCount={companyMembersList.length}
            pendingInvites={pendingCompanyInvites}
            folders={companyFolders}
            documents={companyDocumentsList}
            selectedFolderId={selectedCompanyFolderId}
            onFolderSelect={handleCompanyFolderSelect}
            onNavigateHome={handleCompanyNavigateHome}
            onOpenDocument={handleOpenCompanyDocument}
            onCreateFolder={handleCreateCompanyFolder}
            onAddFile={handleAddCompanyFile}
            onDeleteFile={handleDeleteCompanyFile}
            onTogglePinDocument={handleTogglePinCompanyDocument}
            maxUploadMb={usageMeters?.limits?.max_upload_mb}
          />
        );
      case "calendar":
        return (
          <CalendarView
            events={calendarEventList}
            dayRecords={calendarDayRecords}
            onCreateEvent={handleCreateCalendarEvent}
            onUpdateEvent={handleUpdateCalendarEvent}
            onDeleteEvent={handleDeleteCalendarEvent}
            onOpenDayRecord={openCalendarDayRecord}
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
            user={userProfile}
            activeTab={isProfileTab(tab) ? tab : "info"}
            teamCompany={teamCompany}
            pendingCompanyInvites={pendingCompanyInvites}
            pendingIncomingInvite={pendingIncomingInvite != null}
            sharedFolderCount={
              areas.filter((area) => area.visibility === "shared").length
            }
            onOpenSharedFolders={() => {
              navigate("/?filter=shared");
            }}
            onOpenCompany={() => {
              navigate("/company");
            }}
            onCreateCompany={() => {
              navigate("/company");
            }}
            onUserUpdated={setUserProfile}
          />
        );
      default:
        return null;
    }
  };

  if (archiveLoadState !== "ready") {
    return (
      <AppShellSkeleton
        errorMessage={
          archiveLoadState === "error" ? loadErrorMessage : null
        }
        onRetry={archiveLoadState === "error" ? retryArchiveLoad : undefined}
      />
    );
  }

  return (
    <>
      <div className="mesh-gradient" aria-hidden="true" />
      <div className="app-shell relative z-10 flex w-full overflow-hidden">
        <div className="hidden h-full shrink-0 md:flex">
          <Sidebar
            user={userProfile}
            activeNav={activeNav}
            onNavChange={handleNavChange}
          />
        </div>
        <main className="relative flex h-full min-w-0 flex-1 flex-col overflow-hidden bg-transparent">
          <Header
            onNavigateHome={handleNavigateHome}
            userPlan={userProfile.plan}
            onUpgradePro={() => navigate("/profile/plans")}
            notificationEvent={notificationEvent}
            onInviteAccepted={() => {
              void reloadFoldersAfterInvite();
              void reloadTeamCompany();
            }}
          />
          <WorkspaceAnnouncementBanner />
          <div className="flex min-h-0 flex-1 overflow-hidden">
            <div className="relative h-full min-h-0 w-full min-w-0 overflow-hidden lg:w-[72%] lg:shrink-0 min-[1800px]:lg:w-[68%]">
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
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={
                    activeNav === "areas"
                      ? `areas-${selectedDocumentId ?? selectedAreaId ?? "home"}`
                      : activeNav === "folders"
                        ? `company-${selectedCompanyDocumentId ?? selectedCompanyFolderId ?? "home"}`
                        : activeNav
                  }
                  initial={{ opacity: 0, x: -16 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 16 }}
                  transition={{ duration: 0.28, ease: [0.2, 1, 0.2, 1] }}
                  className="h-full min-h-0 w-full overflow-hidden"
                >
                  {mainContent()}
                </motion.div>
              </AnimatePresence>
            </div>
            <div className="hidden h-full min-h-0 w-[28%] shrink-0 lg:block min-[1800px]:w-[32%]">
              <RightPanel
                events={
                  activeNav === "folders"
                    ? companyCalendarEventList
                    : calendarEventList
                }
                dayRecords={calendarDayRecords}
                storageStats={
                  activeNav === "folders"
                    ? teamStorageStats
                    : personalStorageStats
                }
                promo={promoCard}
                variant={rightPanelVariant}
                companyMembers={companyMembersList}
                companyId={teamCompany?.id ?? null}
                hasTeamCompany={teamCompany != null}
                canManageCompany={teamCompany?.can_manage ?? false}
                pendingInvites={pendingCompanyInvites}
                onCompanyInviteSent={handleCompanyInviteSent}
                onCreateCalendarEvent={handleCreateCalendarEvent}
                onDeleteCalendarEvent={handleDeleteCalendarEvent}
                onOpenDayRecord={openCalendarDayRecord}
                documentChatDocuments={
                  activeNav === "folders"
                    ? companyDocumentChatDocuments
                    : documentChatDocuments
                }
                documentChatScope={
                  activeNav === "folders"
                    ? selectedCompanyDocumentId
                      ? "file"
                      : "folder"
                    : selectedDocumentId
                      ? "file"
                      : "folder"
                }
                documentChatFolderTitle={
                  activeNav === "folders"
                    ? selectedCompanyFolderId
                      ? (companyFolders.find(
                          (folder) => folder.id === selectedCompanyFolderId,
                        )?.title ?? undefined)
                      : undefined
                    : selectedAreaId
                      ? (areas.find((area) => area.id === selectedAreaId)
                          ?.title ?? undefined)
                      : undefined
                }
                documentChatHistoryKey={documentChatHistoryKey}
                documentChatWorkspaceId={documentChatWorkspaceId}
                documentChatScopeType={documentChatApi.scopeType}
                documentChatScopeId={documentChatApi.scopeId}
                calendarChatHistoryKey={calendarChatHistoryKey}
                calendarChatWorkspaceId={workspaceId}
                onUpdateDocumentReport={
                  activeNav === "folders"
                    ? handleUpdateCompanyDocumentReport
                    : handleUpdateDocumentReport
                }
                usage={usageMeters}
              />
            </div>
          </div>
        </main>
      </div>

      <MobileBottomNav
        user={userProfile}
        activeNav={activeNav}
        onNavChange={handleNavChange}
        createMode={
          activeNav === "areas" && selectedDocumentId == null
        }
        onCreateFolder={() => setAreasCreateAction("folder")}
        onAddFile={() => setAreasCreateAction("file")}
        hidden={mobilePanelOpen}
      />

      {showMobileChatFab && !mobilePanelOpen && (
        <MobileChatFab onClick={() => setMobilePanelOpen(true)} />
      )}

      <MobilePanelSheet
        open={mobilePanelOpen}
        onClose={() => setMobilePanelOpen(false)}
        title={mobilePanelTitle}
      >
        <RightPanel
          layout="sheet"
          onCloseSheet={() => setMobilePanelOpen(false)}
          events={
            activeNav === "folders"
              ? companyCalendarEventList
              : calendarEventList
          }
          dayRecords={calendarDayRecords}
          storageStats={
            activeNav === "folders" ? teamStorageStats : personalStorageStats
          }
          promo={promoCard}
          variant={rightPanelVariant}
          companyMembers={companyMembersList}
          companyId={teamCompany?.id ?? null}
          hasTeamCompany={teamCompany != null}
          canManageCompany={teamCompany?.can_manage ?? false}
          pendingInvites={pendingCompanyInvites}
          onCompanyInviteSent={handleCompanyInviteSent}
          onCreateCalendarEvent={handleCreateCalendarEvent}
          onDeleteCalendarEvent={handleDeleteCalendarEvent}
          onOpenDayRecord={openCalendarDayRecord}
          documentChatDocuments={
            activeNav === "folders"
              ? companyDocumentChatDocuments
              : documentChatDocuments
          }
          documentChatScope={
            activeNav === "folders"
              ? selectedCompanyDocumentId
                ? "file"
                : "folder"
              : selectedDocumentId
                ? "file"
                : "folder"
          }
          documentChatFolderTitle={
            activeNav === "folders"
              ? selectedCompanyFolderId
                ? (companyFolders.find(
                    (folder) => folder.id === selectedCompanyFolderId,
                  )?.title ?? undefined)
                : undefined
              : selectedAreaId
                ? (areas.find((area) => area.id === selectedAreaId)?.title ??
                  undefined)
                : undefined
          }
          documentChatHistoryKey={documentChatHistoryKey}
          documentChatWorkspaceId={documentChatWorkspaceId}
          documentChatScopeType={documentChatApi.scopeType}
          documentChatScopeId={documentChatApi.scopeId}
          calendarChatHistoryKey={calendarChatHistoryKey}
          calendarChatWorkspaceId={workspaceId}
          onUpdateDocumentReport={
            activeNav === "folders"
              ? handleUpdateCompanyDocumentReport
              : handleUpdateDocumentReport
          }
          usage={usageMeters}
        />
      </MobilePanelSheet>

      <EditFolderModal
        open={isEditFolderOpen}
        area={editingArea}
        onClose={() => {
          setIsEditFolderOpen(false);
          setEditingAreaId(null);
        }}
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

function RequireAuth() {
  const authenticated = useSyncExternalStore(
    subscribeAuth,
    getAuthSnapshot,
    () => false,
  );
  const [booting, setBooting] = useState(!authenticated);

  useEffect(() => {
    if (authenticated) {
      setBooting(false);
      return;
    }
    let cancelled = false;
    void bootstrapSession().finally(() => {
      if (!cancelled) setBooting(false);
    });
    return () => {
      cancelled = true;
    };
  }, [authenticated]);

  if (booting) {
    return <AppShellSkeleton />;
  }
  if (!authenticated) {
    return <Navigate to="/login" replace />;
  }
  return <AppLayout />;
}

export default function App() {
  return (
    <Routes>
      <Route element={<AuthLayout />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
      </Route>
      <Route path="/auth/vk/complete" element={<VkCompletePage />} />
      <Route path="/legal/terms" element={<TermsPage />} />
      <Route path="/legal/privacy" element={<PrivacyPage />} />
      <Route element={<RequireAuth />}>
        <Route index element={<RouteSlot />} />
        <Route path="doc/:documentId" element={<RouteSlot />} />
        <Route path="folder/:areaId" element={<RouteSlot />} />
        <Route path="folder/:areaId/doc/:documentId" element={<RouteSlot />} />
        <Route path="company" element={<RouteSlot />} />
        <Route path="company/doc/:documentId" element={<RouteSlot />} />
        <Route path="company/folder/:folderId" element={<RouteSlot />} />
        <Route
          path="company/folder/:folderId/doc/:documentId"
          element={<RouteSlot />}
        />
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
