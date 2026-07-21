import {
  useCallback,
  useEffect,
  useMemo,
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
  breadcrumb,
  promoCard,
} from "./data/mock";
import { AppShellSkeleton } from "./components/layout/AppShellSkeleton";
import { Header } from "./components/layout/Header";
import { MobileBottomNav } from "./components/layout/MobileBottomNav";
import { MobilePanelSheet } from "./components/layout/MobilePanelSheet";
import { RightPanel } from "./components/layout/RightPanel";
import { Sidebar } from "./components/layout/Sidebar";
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
import { getAuthSnapshot, subscribeAuth } from "./lib/auth";
import {
  createCalendarEventApi,
  createFolderApi,
  createTeamCompany,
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
  fetchWorkspaces,
  inviteFolderMember,
  removeFolderMember,
  updateCalendarEventApi,
  type ApiNotification,
  type ApiTeamCompany,
} from "./lib/api";
import {
  mapDocumentDetail,
  mapDocumentListItem,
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
  createDocument,
  createEmptyArea,
  moveDocument,
  shareArea,
  removeAreaMember,
  suggestMergedFolderTitle,
  syncAreaFileCounts,
  syncCompanyFolderFileCounts,
} from "./lib/archive";
import { buildStorageStats } from "./lib/plans";
import { isProfileTab, navFromPathname, pathForNav } from "./lib/routes";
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
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [mobilePanelOpen, setMobilePanelOpen] = useState(false);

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

  const personalStorageStats = useMemo(
    () => buildStorageStats(userProfile.plan, documentsList),
    [userProfile.plan, documentsList],
  );

  const teamStorageStats = useMemo(
    () => buildStorageStats(userProfile.plan, companyDocumentsList),
    [userProfile.plan, companyDocumentsList],
  );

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
    void (async () => {
      try {
        const detail = await fetchDocumentDetail(numericId);
        if (cancelled) return;
        const mapped = mapDocumentDetail(detail);
        setDocumentsList((current) =>
          current.map((doc) =>
            doc.id === mapped.id
              ? {
                  ...doc,
                  transcription: mapped.transcription,
                  reportMarkdown: mapped.reportMarkdown,
                  title: mapped.title,
                  tag: mapped.tag,
                  dateLabel: mapped.dateLabel,
                  areaId: mapped.areaId,
                }
              : doc,
          ),
        );
      } catch {
        /* keep list item without content */
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [archiveLoadState, selectedDocumentId]);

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
      return;
    }
    const exists = areasList.some((area) => area.id === selectedAreaId);
    if (!exists) {
      setIsEditFolderOpen(false);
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
            color_key: "blue",
          });
          const area = mapFolderToArea(created, []);
          if (coverUrl) area.coverUrl = coverUrl;
          if (subtitle) area.subtitle = subtitle;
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

  const refreshFolderFromApi = useCallback(
    async (folderId: number) => {
      if (workspaceId == null) return;
      const folders = await fetchFolders(workspaceId);
      const folder = folders.find((item) => item.id === folderId);
      if (!folder) return;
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
              subtitle:
                mapped.visibility === "shared"
                  ? mapped.subtitle
                  : existing.fileCount > 0
                    ? existing.subtitle
                    : mapped.subtitle,
              coverUrl: existing.coverUrl,
              pinned: existing.pinned,
            }
          : mapped;
        if (index < 0) return [...current, nextArea];
        return current.map((area, i) => (i === index ? nextArea : area));
      });
    },
    [workspaceId],
  );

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
      setDocumentsList(allDocs.map(mapDocumentListItem));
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

  const handleRenameDocument = useCallback((updateDocumentId: string) => {
    setDocumentsList((current) => {
      const target = current.find((doc) => doc.id === updateDocumentId);
      if (!target) return current;
      const nextTitle = window.prompt("Новое название файла", target.title)?.trim();
      if (!nextTitle || nextTitle === target.title) return current;
      setToastMessage("Название файла обновлено");
      return current.map((doc) =>
        doc.id === updateDocumentId ? { ...doc, title: nextTitle } : doc,
      );
    });
  }, []);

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
    (title: string, targetFolderId: string | null, tag: DocumentTag) => {
      setCompanyDocumentsList((current) => [
        ...current,
        createCompanyDocument(title, targetFolderId, tag),
      ]);
    },
    [],
  );

  const handleDeleteCompanyFile = useCallback(
    (deleteDocumentId: string) => {
      setCompanyDocumentsList((current) =>
        current.filter((doc) => doc.id !== deleteDocumentId),
      );
      if (selectedCompanyDocumentId === deleteDocumentId) {
        navigate(
          selectedCompanyFolderId
            ? `/company/folder/${selectedCompanyFolderId}`
            : "/company",
        );
      }
    },
    [navigate, selectedCompanyDocumentId, selectedCompanyFolderId],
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

  const handleRenameCompanyDocument = useCallback((updateDocumentId: string) => {
    setCompanyDocumentsList((current) => {
      const target = current.find((doc) => doc.id === updateDocumentId);
      if (!target) return current;
      const nextTitle = window.prompt("Новое название файла", target.title)?.trim();
      if (!nextTitle || nextTitle === target.title) return current;
      setToastMessage("Название файла обновлено");
      return current.map((doc) =>
        doc.id === updateDocumentId ? { ...doc, title: nextTitle } : doc,
      );
    });
  }, []);

  const handleCompanyNavigateRoot = useCallback(() => {
    if (selectedCompanyDocumentId && selectedCompanyFolderId) {
      navigate(`/company/folder/${selectedCompanyFolderId}`);
      return;
    }
    if (selectedCompanyDocumentId) {
      navigate("/company");
      return;
    }
    navigate("/company");
  }, [navigate, selectedCompanyDocumentId, selectedCompanyFolderId]);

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

  const showMobilePanelTrigger =
    activeNav !== "profile" && activeNav !== "support";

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

  const companyDisplayName = teamCompany?.name ?? "Компания";

  const currentBreadcrumb = useMemo(() => {
    if (activeNav === "folders" && selectedCompanyDocument) {
      const folder = selectedCompanyDocument.companyFolderId
        ? companyFolders.find(
            (item) => item.id === selectedCompanyDocument.companyFolderId,
          )
        : null;
      return {
        parent: folder?.title ?? companyDisplayName,
        current: selectedCompanyDocument.title,
      };
    }
    if (activeNav === "folders" && selectedCompanyFolderId) {
      const folder = companyFolders.find(
        (item) => item.id === selectedCompanyFolderId,
      );
      return {
        parent: companyDisplayName,
        current: folder?.title ?? "Папка",
      };
    }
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
  }, [
    activeNav,
    areas,
    companyFolders,
    selectedAreaId,
    selectedCompanyDocument,
    selectedCompanyFolderId,
    selectedDocument,
    companyDisplayName,
  ]);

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
      <div className="app-shell relative z-10 flex w-screen overflow-hidden">
        <div className="hidden h-full shrink-0 md:flex">
          <Sidebar
            user={userProfile}
            activeNav={activeNav}
            onNavChange={handleNavChange}
          />
        </div>
        <main className="relative flex h-full min-w-0 flex-1 flex-col overflow-hidden bg-transparent pb-[calc(3.5rem+env(safe-area-inset-bottom))] md:pb-0">
          <Header
            breadcrumb={currentBreadcrumb}
            onNavigateRoot={
              activeNav === "areas" &&
              (selectedAreaId || selectedDocumentId)
                ? handleNavigateRoot
                : activeNav === "folders" &&
                    (selectedCompanyFolderId || selectedCompanyDocumentId)
                  ? handleCompanyNavigateRoot
                  : undefined
            }
            onEditFolder={
              activeNav === "areas" && selectedAreaId && !selectedDocumentId
                ? () => setIsEditFolderOpen(true)
                : undefined
            }
            onEditCurrent={
              activeNav === "areas" && selectedDocument
                ? () => handleRenameDocument(selectedDocument.id)
                : activeNav === "folders" && selectedCompanyDocument
                  ? () => handleRenameCompanyDocument(selectedCompanyDocument.id)
                  : undefined
            }
            userPlan={userProfile.plan}
            onUpgradePro={() => navigate("/profile/plans")}
            onInviteAccepted={() => {
              void reloadFoldersAfterInvite();
              void reloadTeamCompany();
            }}
            onOpenMobilePanel={() => setMobilePanelOpen(true)}
            showMobilePanelTrigger={showMobilePanelTrigger}
            mobilePanelVariant={rightPanelVariant}
          />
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
                onUpdateDocumentReport={
                  activeNav === "folders"
                    ? handleUpdateCompanyDocumentReport
                    : handleUpdateDocumentReport
                }
              />
            </div>
          </div>
        </main>
      </div>

      <MobileBottomNav
        user={userProfile}
        activeNav={activeNav}
        onNavChange={handleNavChange}
      />

      <MobilePanelSheet
        open={mobilePanelOpen}
        onClose={() => setMobilePanelOpen(false)}
        title={mobilePanelTitle}
      >
        <RightPanel
          layout="sheet"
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
          onUpdateDocumentReport={
            activeNav === "folders"
              ? handleUpdateCompanyDocumentReport
              : handleUpdateDocumentReport
          }
        />
      </MobilePanelSheet>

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

function RequireAuth() {
  const authenticated = useSyncExternalStore(
    subscribeAuth,
    getAuthSnapshot,
    () => false,
  );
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
