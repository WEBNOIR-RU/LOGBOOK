import { useEffect, useMemo, useState, type MouseEvent } from "react";
import { AnimatePresence, motion } from "motion/react";
import type {
  CompanyFolder,
  CompanyRole,
  Document,
  DocumentTag,
} from "../../types";
import { sortByPinned } from "../../lib/archive";
import { CreateItemModal } from "../areas/CreateItemModal";
import { DeleteConfirmModal } from "../areas/DeleteConfirmModal";
import { DocumentCard } from "../areas/DocumentCard";
import {
  ContextMenu,
  type ContextMenuAction,
} from "../ui/ContextMenu";
import { Icon } from "../ui/Icon";
import { Toast } from "../ui/Toast";

const ROLE_LABELS: Record<CompanyRole, string> = {
  admin: "Админ",
  member: "Участник",
  viewer: "Наблюдатель",
};

const CARD_LAYOUT_TRANSITION = {
  duration: 0.22,
  ease: [0.2, 1, 0.2, 1] as const,
};

type FormMode = "folder" | "file" | null;

interface CompanyViewProps {
  companyName: string;
  memberCount: number;
  folders: CompanyFolder[];
  documents: Document[];
  selectedFolderId: string | null;
  pendingInvites?: number;
  onFolderSelect: (folderId: string) => void;
  onNavigateHome: () => void;
  onOpenDocument: (documentId: string) => void;
  onCreateFolder: (
    title: string,
    teamLabel: string,
    coverUrl?: string,
  ) => void;
  onAddFile: (
    title: string,
    folderId: string | null,
    tag: DocumentTag,
    file?: File,
    options?: { onUploadProgress?: (percent: number) => void },
  ) => void | Promise<void>;
  onDeleteFile: (documentId: string) => void | Promise<void>;
  onTogglePinDocument: (documentId: string) => void;
  /** Plan upload cap in MB (`max_upload_mb`). */
  maxUploadMb?: number;
}

function CompanyFolderCard({
  folder,
  onClick,
}: {
  folder: CompanyFolder;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="company-folder-card group relative aspect-square w-full cursor-pointer rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
    >
      <div
        aria-hidden="true"
        className="company-folder-shell company-folder-back company-folder-back--3 pointer-events-none absolute inset-[8%] rounded-xl border border-white/12"
      />
      <div
        aria-hidden="true"
        className="company-folder-shell company-folder-back company-folder-back--2 pointer-events-none absolute inset-[5%] rounded-xl border border-white/16"
      />
      <div
        aria-hidden="true"
        className="company-folder-shell company-folder-back company-folder-back--1 pointer-events-none absolute inset-[2.5%] rounded-xl border border-white/20"
      />

      {/* Фон крутится отдельно — текст в оверлее без transform, иначе мутнеет */}
      <div className="company-folder-shell company-folder-front absolute inset-0 z-10 overflow-hidden rounded-xl border-2 border-white/20 shadow-sm">
        {folder.coverUrl ? (
          <div
            className="absolute inset-0 bg-cover bg-center opacity-55"
            style={{ backgroundImage: `url('${folder.coverUrl}')` }}
            aria-hidden="true"
          />
        ) : null}
        <div className="absolute inset-0 bg-gradient-to-b from-black/20 via-black/45 to-black/82" />
      </div>

      <div className="company-folder-content pointer-events-none absolute inset-0 z-20">
        <div className="absolute left-2.5 top-2.5 flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-white backdrop-blur-[2px]">
          <Icon name="domain" className="text-[15px]" />
        </div>

        <div className="absolute inset-x-0 bottom-0 space-y-1 p-3">
          <p className="company-folder-title text-[12px] font-bold leading-tight text-white min-[1920px]:text-[13px]">
            {folder.title}
          </p>
          <p className="text-[9px] text-white/70">
            {folder.teamLabel ?? "Команда"} · {ROLE_LABELS[folder.role]}
          </p>
          <div className="flex items-baseline gap-1 pt-0.5">
            <span className="text-lg font-bold leading-none text-white">
              {folder.fileCount}
            </span>
            <span className="text-[8px] text-white/60">файлов</span>
          </div>
        </div>
      </div>
    </button>
  );
}

export function CompanyView({
  companyName,
  memberCount,
  folders,
  documents,
  selectedFolderId,
  pendingInvites = 0,
  onFolderSelect,
  onNavigateHome,
  onOpenDocument,
  onCreateFolder,
  onAddFile,
  onDeleteFile,
  onTogglePinDocument,
  maxUploadMb,
}: CompanyViewProps) {
  const [formMode, setFormMode] = useState<FormMode>(null);
  const [lastFormMode, setLastFormMode] =
    useState<Exclude<FormMode, null>>("folder");
  const [fileTargetFolderId, setFileTargetFolderId] = useState<string>("");
  const [deleteTarget, setDeleteTarget] = useState<Document | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    document: Document;
  } | null>(null);

  const selectedFolder = useMemo(
    () => folders.find((folder) => folder.id === selectedFolderId) ?? null,
    [folders, selectedFolderId],
  );

  const folderDocuments = useMemo(() => {
    if (!selectedFolderId) return [];
    return sortByPinned(
      documents.filter((doc) => doc.companyFolderId === selectedFolderId),
    );
  }, [documents, selectedFolderId]);

  const rootDocuments = useMemo(
    () => sortByPinned(documents.filter((doc) => !doc.companyFolderId)),
    [documents],
  );

  const isInsideFolder = selectedFolder !== null;
  const isHomeEmpty = !isInsideFolder && folders.length === 0 && rootDocuments.length === 0;

  useEffect(() => {
    if (formMode !== "file") return;
    if (selectedFolderId) {
      setFileTargetFolderId(selectedFolderId);
      return;
    }
    setFileTargetFolderId((current) => {
      if (current === "") return "";
      if (current && folders.some((folder) => folder.id === current)) {
        return current;
      }
      return "";
    });
  }, [formMode, folders, selectedFolderId]);

  useEffect(() => {
    if (formMode) setLastFormMode(formMode);
  }, [formMode]);

  const openCreateFile = () => {
    setFormMode("file");
  };

  const closeCreateModal = () => setFormMode(null);

  const openDocMenu = (event: MouseEvent, doc: Document) => {
    setContextMenu({ x: event.clientX, y: event.clientY, document: doc });
  };

  const contextMenuItems = useMemo<ContextMenuAction[]>(() => {
    if (!contextMenu) return [];
    const doc = contextMenu.document;
    return [
      {
        id: "open",
        label: "Открыть",
        icon: "folder_open",
        onSelect: () => onOpenDocument(doc.id),
      },
      {
        id: "pin",
        label: doc.pinned ? "Открепить" : "Закрепить",
        icon: doc.pinned ? "pin_fill" : "pin",
        onSelect: () => onTogglePinDocument(doc.id),
      },
      {
        id: "delete",
        label: "Удалить",
        icon: "delete",
        danger: true,
        separatorBefore: true,
        onSelect: () => setDeleteTarget(doc),
      },
    ];
  }, [contextMenu, onOpenDocument, onTogglePinDocument]);

  return (
    <div className="relative flex h-full min-h-0 w-full flex-col overflow-hidden border-r border-blue-50 pt-[5px] pr-[5px] pb-0 pl-4 md:pb-4">
      {!isInsideFolder ? (
        <>
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-[18px] font-bold text-on-surface min-[1920px]:text-[20px]">
                {companyName}
              </h2>
              <p className="mt-1 text-[12px] text-on-surface-variant opacity-60">
                Общий архив сотрудников — чат, отчёты и файлы по командам
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5 rounded-md border border-blue-100 bg-blue-50/60 px-3 py-1.5 text-[10px] font-bold text-on-surface">
                <Icon name="people" className="text-[13px]" />
                {memberCount} сотрудников
              </div>
              <div className="flex items-center gap-1.5 rounded-md border border-blue-100 bg-blue-50/40 px-3 py-1.5 text-[10px] font-bold text-on-surface">
                <Icon name="person_add" className="text-[13px]" />
                {pendingInvites} приглашение
              </div>
              <button
                type="button"
                onClick={() => setFormMode("folder")}
                className="inline-flex items-center gap-1.5 rounded-md border border-border-muted bg-white px-3 py-1.5 text-[10px] font-bold text-on-surface transition-colors hover:bg-surface-panel"
              >
                <Icon name="create_new_folder" className="text-[14px]" />
                Папка
              </button>
              <button
                type="button"
                onClick={openCreateFile}
                className="inline-flex items-center gap-1.5 rounded-md bg-accent-blue px-3 py-1.5 text-[10px] font-bold text-white shadow-sm shadow-accent-blue/30 transition-colors hover:bg-accent-blue/90"
              >
                <Icon name="add" className="text-[14px]" />
                Файл
              </button>
            </div>
          </div>

          <div
            data-workspace-scroll
            className="no-scrollbar min-h-0 flex-1 overflow-y-auto"
          >
            <div className="workspace-card-grid workspace-card-grid--airy grid grid-cols-2 gap-2 content-start sm:grid-cols-[repeat(auto-fill,minmax(116px,1fr))] sm:gap-3 md:grid-cols-[repeat(auto-fill,minmax(116px,140px))] min-[1920px]:grid-cols-[repeat(auto-fill,minmax(140px,168px))] min-[1920px]:gap-4">
              <AnimatePresence mode="popLayout" initial={false}>
                {folders.map((folder) => (
                  <motion.div
                    key={`company-folder-${folder.id}`}
                    layout
                    initial={{ opacity: 0, scale: 0.92 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    transition={CARD_LAYOUT_TRANSITION}
                    className="w-full"
                  >
                    <CompanyFolderCard
                      folder={folder}
                      onClick={() => onFolderSelect(folder.id)}
                    />
                  </motion.div>
                ))}
                {rootDocuments.map((doc) => (
                  <motion.div
                    key={`company-doc-${doc.id}`}
                    layout
                    initial={{ opacity: 0, scale: 0.92 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    transition={CARD_LAYOUT_TRANSITION}
                    className="w-full"
                  >
                    <DocumentCard
                      document={doc}
                      tone="company"
                      onClick={() => onOpenDocument(doc.id)}
                      onTogglePin={() => onTogglePinDocument(doc.id)}
                      onDelete={() => setDeleteTarget(doc)}
                      onContextMenu={(event) => openDocMenu(event, doc)}
                    />
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
            {isHomeEmpty ? (
              <div className="mt-8 flex flex-col items-center justify-center py-12 text-center">
                <p className="text-[13px] font-bold text-on-surface-variant opacity-70">
                  Здесь пока пусто
                </p>
                <p className="mt-2 max-w-sm text-[11px] text-on-surface-variant opacity-50">
                  Создайте папку команды или добавьте файл на главную компании.
                </p>
              </div>
            ) : null}
          </div>
        </>
      ) : (
        <>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-blue-100/70 bg-gradient-to-r from-blue-50/50 via-white to-white px-3 py-2.5">
            <div className="flex min-w-0 items-center gap-2">
              <button
                type="button"
                onClick={onNavigateHome}
                className="flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-border-muted bg-white px-2.5 text-on-surface transition-colors hover:bg-surface-panel min-[1920px]:h-9 min-[1920px]:px-3"
                aria-label="К компании"
                title="К компании"
              >
                <Icon
                  name="arrow_back"
                  className="text-[16px] min-[1920px]:text-[18px]"
                />
                <span className="text-[10px] font-bold min-[1920px]:text-[12px]">
                  Назад
                </span>
              </button>
              <div className="min-w-0">
                <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-on-surface-variant opacity-50">
                  {selectedFolder.teamLabel ?? "Команда"} ·{" "}
                  {ROLE_LABELS[selectedFolder.role]}
                </p>
                <h2 className="mt-0.5 truncate text-[16px] font-bold text-on-surface min-[1920px]:text-[18px]">
                  {selectedFolder.title}
                </h2>
              </div>
            </div>
            <button
              type="button"
              onClick={openCreateFile}
              className="inline-flex items-center gap-1.5 rounded-md bg-accent-blue px-3 py-1.5 text-[10px] font-bold text-white shadow-sm shadow-accent-blue/30 transition-colors hover:bg-accent-blue/90"
            >
              <Icon name="add" className="text-[14px]" />
              Файл
            </button>
          </div>

          <div
            data-workspace-scroll
            className="no-scrollbar min-h-0 flex-1 overflow-y-auto"
          >
            <div className="workspace-card-grid grid grid-cols-2 gap-2 content-start sm:grid-cols-[repeat(auto-fill,minmax(116px,1fr))] sm:gap-3 md:grid-cols-[repeat(auto-fill,minmax(116px,140px))] min-[1920px]:grid-cols-[repeat(auto-fill,minmax(140px,168px))] min-[1920px]:gap-4">
              <AnimatePresence mode="popLayout" initial={false}>
                {folderDocuments.map((doc) => (
                  <motion.div
                    key={`company-doc-${doc.id}`}
                    layout
                    initial={{ opacity: 0, scale: 0.92 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    transition={CARD_LAYOUT_TRANSITION}
                    className="w-full"
                  >
                    <DocumentCard
                      document={doc}
                      tone="company"
                      onClick={() => onOpenDocument(doc.id)}
                      onTogglePin={() => onTogglePinDocument(doc.id)}
                      onDelete={() => setDeleteTarget(doc)}
                      onContextMenu={(event) => openDocMenu(event, doc)}
                    />
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>

            {folderDocuments.length === 0 ? (
              <div className="mt-8 flex flex-col items-center justify-center py-12 text-center">
                <p className="text-[13px] font-bold text-on-surface-variant opacity-70">
                  В папке пока пусто
                </p>
                <p className="mt-2 max-w-sm text-[11px] text-on-surface-variant opacity-50">
                  Добавьте файл — отчёт и транскрибация появятся автоматически,
                  а чат справа работает по всем файлам папки.
                </p>
              </div>
            ) : null}
          </div>
        </>
      )}

      <CreateItemModal
        open={formMode !== null}
        mode={formMode ?? lastFormMode}
        folderTitle={
          formMode === "file"
            ? fileTargetFolderId
              ? (folders.find((folder) => folder.id === fileTargetFolderId)
                  ?.title ?? selectedFolder?.title)
              : selectedFolder?.title ?? "Главная компании"
            : undefined
        }
        folderOptions={
          formMode === "file" && !isInsideFolder
            ? [
                { id: "", title: "Главная компании" },
                ...folders.map((folder) => ({
                  id: folder.id,
                  title: folder.title,
                })),
              ]
            : undefined
        }
        selectedFolderId={fileTargetFolderId}
        onFolderChange={setFileTargetFolderId}
        maxUploadMb={maxUploadMb}
        onClose={closeCreateModal}
        onSubmit={({ title, subtitle, tag, coverUrl, file }, options) => {
          if (formMode === "folder") {
            onCreateFolder(title, subtitle, coverUrl);
            closeCreateModal();
            return;
          }

          const targetId = selectedFolderId || fileTargetFolderId || null;
          return Promise.resolve(
            onAddFile(title, targetId, tag, file, options),
          ).then(() => {
            closeCreateModal();
            setToastMessage("Файл загружен, идёт обработка");
          });
        }}
      />

      <DeleteConfirmModal
        open={deleteTarget !== null}
        title="Удалить файл?"
        description={
          deleteTarget
            ? `«${deleteTarget.title}» будет удалён из папки компании.`
            : ""
        }
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (!deleteTarget) return;
          const target = deleteTarget;
          setDeleteTarget(null);
          void Promise.resolve(onDeleteFile(target.id))
            .then(() => {
              setToastMessage("Файл удалён");
            })
            .catch(() => {
              /* error toast is set in App */
            });
        }}
      />

      {toastMessage ? (
        <Toast message={toastMessage} onClose={() => setToastMessage(null)} />
      ) : null}

      <ContextMenu
        open={contextMenu !== null}
        x={contextMenu?.x ?? 0}
        y={contextMenu?.y ?? 0}
        items={contextMenuItems}
        onClose={() => setContextMenu(null)}
      />
    </div>
  );
}
