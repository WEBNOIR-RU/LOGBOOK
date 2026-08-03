import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type MouseEvent,
} from "react";
import { AnimatePresence, motion } from "motion/react";
import { sortByPinned } from "../../lib/archive";
import type { Area, Document, DocumentTag } from "../../types";
import { AddFromHomeModal } from "../areas/AddFromHomeModal";
import { AreasToolbar } from "../areas/AreasToolbar";
import { CreateItemModal } from "../areas/CreateItemModal";
import { DeleteConfirmModal } from "../areas/DeleteConfirmModal";
import { DocumentCard } from "../areas/DocumentCard";
import { FolderCard } from "../areas/FolderCard";
import { ShareFolderModal } from "../areas/ShareFolderModal";
import {
  ContextMenu,
  type ContextMenuAction,
} from "../ui/ContextMenu";
import { Icon } from "../ui/Icon";
import { Toast } from "../ui/Toast";

const CARD_LAYOUT_TRANSITION = {
  type: "spring" as const,
  stiffness: 420,
  damping: 34,
  mass: 0.75,
};

type FormMode = "folder" | "file" | null;

type DeleteTarget =
  | {
      type: "folder";
      id: string;
      title: string;
      fileCount: number;
      mode: "delete" | "leave";
    }
  | { type: "file"; id: string; title: string }
  | null;

type ContextTarget =
  | { type: "folder"; area: Area }
  | { type: "file"; document: Document };

interface ContextMenuState {
  x: number;
  y: number;
  target: ContextTarget;
}

interface AreasViewProps {
  areas: Area[];
  documents: Document[];
  selectedAreaId: string | null;
  folderFilter?: "all" | "shared";
  draggedDocumentId: string | null;
  folderDropId: string | null;
  onAreaSelect: (areaId: string | null) => void;
  onFolderFilterChange?: (filter: "all" | "shared") => void;
  onCreateFolder: (title: string, subtitle: string, coverUrl?: string) => void;
  onDeleteFolder: (
    areaId: string,
    mode?: "delete" | "leave",
  ) => void | Promise<void>;
  onShareFolder: (areaId: string, userId: number, displayName: string) => void;
  onRemoveMember: (areaId: string, memberId: string) => void;
  onEditFolder?: (areaId: string) => void;
  onAddFile: (
    title: string,
    areaId: string | null,
    tag: DocumentTag,
    file?: File,
    options?: { onUploadProgress?: (percent: number) => void },
  ) => void | Promise<void>;
  onDeleteFile: (documentId: string) => void | Promise<void>;
  onMoveFile: (
    documentId: string,
    targetAreaId: string | null,
    options?: { silent?: boolean },
  ) => void;
  /** Перетащить файл на другой файл на главной → создать папку с обоими */
  onMergeDocumentsIntoFolder: (sourceId: string, targetId: string) => void;
  onTogglePinFolder: (areaId: string) => void;
  onTogglePinDocument: (documentId: string) => void;
  onOpenDocument: (documentId: string) => void;
  onDragStart: (documentId: string) => void;
  onDragEnd: () => void;
  onFolderDragEnter: (areaId: string) => void;
  onFolderDragLeave: () => void;
  onFolderDrop: (event: DragEvent, areaId: string) => void;
  createActionRequest?: "folder" | "file" | null;
  onCreateActionHandled?: () => void;
  /** Plan upload cap in MB (`max_upload_mb`). */
  maxUploadMb?: number;
}

export function AreasView({
  areas,
  documents,
  selectedAreaId,
  folderFilter = "all",
  draggedDocumentId,
  folderDropId,
  onAreaSelect,
  onFolderFilterChange,
  onCreateFolder,
  onDeleteFolder,
  onShareFolder,
  onRemoveMember,
  onEditFolder,
  onAddFile,
  onDeleteFile,
  onMoveFile,
  onMergeDocumentsIntoFolder,
  onTogglePinFolder,
  onTogglePinDocument,
  onOpenDocument,
  onDragStart,
  onDragEnd,
  onFolderDragEnter,
  onFolderDragLeave,
  onFolderDrop,
  createActionRequest = null,
  onCreateActionHandled,
  maxUploadMb,
}: AreasViewProps) {
  const [formMode, setFormMode] = useState<FormMode>(null);
  const [lastFormMode, setLastFormMode] = useState<Exclude<FormMode, null>>("folder");
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget>(null);
  const [isAddFromHomeOpen, setIsAddFromHomeOpen] = useState(false);
  const [shareAreaId, setShareAreaId] = useState<string | null>(null);
  const [documentDropId, setDocumentDropId] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const isDragging = Boolean(draggedDocumentId);
  const isInsideFolder = selectedAreaId !== null;
  const canMergeOnHome = isDragging && !isInsideFolder;

  useEffect(() => {
    if (!draggedDocumentId) setDocumentDropId(null);
  }, [draggedDocumentId]);

  useEffect(() => {
    if (formMode) setLastFormMode(formMode);
  }, [formMode]);

  const onCreateActionHandledRef = useRef(onCreateActionHandled);
  onCreateActionHandledRef.current = onCreateActionHandled;

  useEffect(() => {
    if (!createActionRequest) return;
    setFormMode(createActionRequest);
    onCreateActionHandledRef.current?.();
  }, [createActionRequest]);

  const selectedArea = useMemo(
    () => areas.find((area) => area.id === selectedAreaId) ?? null,
    [areas, selectedAreaId],
  );

  const visibleAreas = useMemo(() => {
    const filtered =
      folderFilter === "shared"
        ? areas.filter((area) => area.visibility === "shared")
        : areas;
    return sortByPinned(filtered);
  }, [areas, folderFilter]);

  const shareTarget = useMemo(
    () => areas.find((area) => area.id === shareAreaId) ?? null,
    [areas, shareAreaId],
  );

  const rootDocuments = useMemo(
    () => documents.filter((doc) => !doc.areaId),
    [documents],
  );

  const visibleDocuments = useMemo(() => {
    const list = selectedAreaId
      ? documents.filter((doc) => doc.areaId === selectedAreaId)
      : rootDocuments;
    return sortByPinned(list);
  }, [documents, rootDocuments, selectedAreaId]);

  const isEmpty =
    visibleDocuments.length === 0 &&
    !isInsideFolder &&
    visibleAreas.length === 0;

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
  }, []);

  const closeCreateModal = () => setFormMode(null);
  const closeDeleteModal = () => setDeleteTarget(null);

  const promptDeleteFolder = (
    areaId: string,
    areaTitle: string,
    mode: "delete" | "leave" = "delete",
  ) => {
    const fileCount = documents.filter((doc) => doc.areaId === areaId).length;
    const area = areas.find((item) => item.id === areaId);
    const resolvedMode =
      mode === "leave" || area?.origin === "invited" ? "leave" : "delete";
    setDeleteTarget({
      type: "folder",
      id: areaId,
      title: areaTitle,
      fileCount,
      mode: resolvedMode,
    });
  };

  const promptDeleteFile = (doc: Document) => {
    setDeleteTarget({
      type: "file",
      id: doc.id,
      title: doc.title,
    });
  };

  const deleteDescription = useMemo(() => {
    if (!deleteTarget) return "";

    if (deleteTarget.type === "file") {
      return `Удалить «${deleteTarget.title}»? Это действие нельзя отменить.`;
    }

    if (deleteTarget.mode === "leave") {
      const area = areas.find((item) => item.id === deleteTarget.id);
      if (area?.origin !== "invited" && area?.visibility === "shared") {
        return `Покинуть «${deleteTarget.title}»? Папка исчезнет из вашего списка, а владение передастся другому участнику.`;
      }
      return `Покинуть «${deleteTarget.title}»? Папка исчезнет из вашего списка.`;
    }

    if (deleteTarget.fileCount > 0) {
      const filesLabel =
        deleteTarget.fileCount === 1
          ? "файл"
          : deleteTarget.fileCount < 5
            ? "файла"
            : "файлов";
      const area = areas.find((item) => item.id === deleteTarget.id);
      const sharedDelete =
        area?.visibility === "shared" && area.origin !== "invited";
      const scope = sharedDelete ? " для всех участников" : "";
      return `Удалить «${deleteTarget.title}»${scope} и ${deleteTarget.fileCount} ${filesLabel} внутри? Это действие нельзя отменить.`;
    }

    const area = areas.find((item) => item.id === deleteTarget.id);
    if (area?.visibility === "shared" && area.origin !== "invited") {
      return `Удалить «${deleteTarget.title}» для всех участников? Это действие нельзя отменить.`;
    }

    return `Удалить «${deleteTarget.title}»? Это действие нельзя отменить.`;
  }, [areas, deleteTarget]);

  const deleteModalTitle = useMemo(() => {
    if (!deleteTarget) return "Удалить элемент?";
    if (deleteTarget.type === "folder" && deleteTarget.mode === "leave") {
      return "Покинуть папку?";
    }
    return "Удалить элемент?";
  }, [deleteTarget]);

  const deleteConfirmLabel = useMemo(() => {
    if (deleteTarget?.type === "folder" && deleteTarget.mode === "leave") {
      return "Покинуть";
    }
    return "Удалить";
  }, [deleteTarget]);

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    closeDeleteModal();

    if (target.type === "folder") {
      void Promise.resolve(onDeleteFolder(target.id, target.mode)).then(() => {
        if (selectedAreaId === target.id) {
          onAreaSelect(null);
        }
        showToast(
          target.mode === "leave" ? "Вы покинули папку" : "Успешно удалено",
        );
      });
      return;
    }

    void Promise.resolve(onDeleteFile(target.id))
      .then(() => {
        showToast("Успешно удалено");
      })
      .catch(() => {
        /* error toast is set in App */
      });
  };

  const handleCreateSubmit = (
    {
      title,
      subtitle,
      tag,
      coverUrl,
      file,
    }: {
      title: string;
      subtitle: string;
      tag: DocumentTag;
      coverUrl?: string;
      file?: File;
    },
    options?: { onUploadProgress?: (percent: number) => void },
  ) => {
    if (formMode === "folder") {
      onCreateFolder(title, subtitle, coverUrl);
      closeCreateModal();
      showToast("Папка создана");
      return;
    }

    if (formMode === "file") {
      return Promise.resolve(
        onAddFile(title, selectedAreaId, tag, file, options),
      ).then(() => {
        closeCreateModal();
        showToast("Файл загружен, идёт обработка");
      });
    }
  };

  const handleFolderDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
  };

  const handleDocumentDrop = useCallback(
    (event: DragEvent, targetId: string) => {
      const sourceId =
        event.dataTransfer.getData("text/plain") || draggedDocumentId;
      setDocumentDropId(null);
      if (!sourceId || sourceId === targetId) {
        onDragEnd();
        return;
      }
      onMergeDocumentsIntoFolder(sourceId, targetId);
      onDragEnd();
    },
    [draggedDocumentId, onDragEnd, onMergeDocumentsIntoFolder],
  );

  const handleAddFromHome = (documentIds: string[]) => {
    if (!selectedAreaId) return;
    for (const documentId of documentIds) {
      onMoveFile(documentId, selectedAreaId, { silent: true });
    }
    setIsAddFromHomeOpen(false);
    showToast(
      documentIds.length === 1
        ? "Файл добавлен с главной"
        : `Добавлено файлов: ${documentIds.length}`,
    );
  };

  const openContextMenu = (
    event: MouseEvent,
    target: ContextTarget,
  ) => {
    setContextMenu({
      x: event.clientX,
      y: event.clientY,
      target,
    });
  };

  const closeContextMenu = useCallback(() => {
    setContextMenu(null);
  }, []);

  const contextMenuItems = useMemo<ContextMenuAction[]>(() => {
    if (!contextMenu) return [];

    if (contextMenu.target.type === "folder") {
      const area = contextMenu.target.area;
      const items: ContextMenuAction[] = [
        {
          id: "open-folder",
          label: "Открыть",
          icon: "folder_open",
          onSelect: () => onAreaSelect(area.id),
        },
        {
          id: "pin-folder",
          label: area.pinned ? "Открепить" : "Закрепить",
          icon: area.pinned ? "pin_fill" : "pin",
          onSelect: () => onTogglePinFolder(area.id),
        },
      ];
      if (onEditFolder && area.origin !== "invited") {
        items.push({
          id: "edit-folder",
          label: "Редактировать",
          icon: "pencil",
          onSelect: () => onEditFolder(area.id),
        });
      }
      if (area.origin !== "invited") {
        items.push({
          id: "share-folder",
          label: "Поделиться",
          icon: "share",
          onSelect: () => setShareAreaId(area.id),
        });
      }
      const canTransferLeave =
        area.visibility === "shared" &&
        area.origin !== "invited" &&
        (area.memberCount ?? 1) > 1;
      if (canTransferLeave) {
        items.push({
          id: "leave-folder",
          label: "Покинуть",
          icon: "box_arrow_right",
          onSelect: () => promptDeleteFolder(area.id, area.title, "leave"),
        });
      }
      items.push({
        id: "delete-folder",
        label:
          area.origin === "invited"
            ? "Покинуть"
            : area.visibility === "shared"
              ? "Удалить для всех"
              : "Удалить",
        icon: "delete",
        danger: true,
        separatorBefore: true,
        onSelect: () =>
          promptDeleteFolder(
            area.id,
            area.title,
            area.origin === "invited" ? "leave" : "delete",
          ),
      });
      return items;
    }

    const doc = contextMenu.target.document;
    const sourceArea = doc.areaId
      ? areas.find((area) => area.id === doc.areaId)
      : null;
    const canMove = sourceArea?.origin !== "invited";
    const moveTargets: ContextMenuAction[] = [];

    if (canMove && doc.areaId) {
      moveTargets.push({
        id: "move-home",
        label: "На главную",
        icon: "home",
        onSelect: () => onMoveFile(doc.id, null),
      });
    }

    if (canMove) {
      for (const area of areas) {
        if (area.id === doc.areaId) continue;
        if (area.origin === "invited") continue;
        moveTargets.push({
          id: `move-${area.id}`,
          label: area.title,
          icon: "folder",
          onSelect: () => onMoveFile(doc.id, area.id),
        });
      }
    }

    return [
      {
        id: "open-file",
        label: "Открыть",
        icon: "folder_open",
        onSelect: () => onOpenDocument(doc.id),
      },
      {
        id: "pin-file",
        label: doc.pinned ? "Открепить" : "Закрепить",
        icon: doc.pinned ? "pin_fill" : "pin",
        onSelect: () => onTogglePinDocument(doc.id),
      },
      {
        id: "move-file",
        label: "Переместить",
        icon: "box_arrow_right",
        disabled: moveTargets.length === 0,
        children: moveTargets.length > 0 ? moveTargets : undefined,
      },
      {
        id: "delete-file",
        label: "Удалить",
        icon: "delete",
        danger: true,
        separatorBefore: true,
        onSelect: () => promptDeleteFile(doc),
      },
    ];
  }, [
    areas,
    contextMenu,
    onAreaSelect,
    onEditFolder,
    onMoveFile,
    onOpenDocument,
    onTogglePinDocument,
    onTogglePinFolder,
  ]);

  return (
    <div className="relative flex h-full min-h-0 w-full flex-col overflow-hidden px-1 pb-0 md:pl-4 md:pr-[5px] md:pb-4">
      <div
        data-workspace-scroll
        className="no-scrollbar relative min-h-0 flex-1 overflow-y-auto"
      >
        <div className="mb-2 px-0 md:mb-0">
          <AreasToolbar
            selectedArea={selectedArea}
            folderFilter={folderFilter}
            onFolderFilterChange={onFolderFilterChange}
            onCreateFolder={() => setFormMode("folder")}
            onAddFile={() => setFormMode("file")}
            onAddFromHome={() => setIsAddFromHomeOpen(true)}
            onShareFolder={() => {
              if (selectedArea) setShareAreaId(selectedArea.id);
            }}
            onRemoveMember={(memberId) => {
              if (selectedArea) onRemoveMember(selectedArea.id, memberId);
            }}
            onEditFolder={
              onEditFolder && selectedArea
                ? () => onEditFolder(selectedArea.id)
                : undefined
            }
            onTogglePinFolder={
              selectedArea
                ? () => onTogglePinFolder(selectedArea.id)
                : undefined
            }
            onDeleteFolder={() => {
              if (!selectedArea) return;
              promptDeleteFolder(
                selectedArea.id,
                selectedArea.title,
                selectedArea.origin === "invited" ? "leave" : "delete",
              );
            }}
            onLeaveFolder={
              selectedArea &&
              selectedArea.visibility === "shared" &&
              selectedArea.origin !== "invited" &&
              (selectedArea.memberCount ?? 1) > 1
                ? () =>
                    promptDeleteFolder(
                      selectedArea.id,
                      selectedArea.title,
                      "leave",
                    )
                : undefined
            }
            onClearSelection={() => onAreaSelect(null)}
          />
        </div>

        <div className="workspace-card-grid grid grid-cols-2 gap-2 content-start sm:grid-cols-[repeat(auto-fill,minmax(116px,1fr))] sm:gap-3 md:grid-cols-[repeat(auto-fill,minmax(116px,140px))] min-[1920px]:grid-cols-[repeat(auto-fill,minmax(140px,168px))] min-[1920px]:gap-4">
          <AnimatePresence mode="popLayout" initial={false}>
            {!isInsideFolder &&
              visibleAreas.map((area) => (
                <motion.div
                  key={`folder-${area.id}`}
                  layout
                  initial={{ opacity: 0, scale: 0.92 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  transition={CARD_LAYOUT_TRANSITION}
                  className="w-full"
                >
                  <FolderCard
                    area={area}
                    isSelected={selectedAreaId === area.id}
                    isDropTarget={folderDropId === area.id}
                    onClick={() => onAreaSelect(area.id)}
                    onTogglePin={() => onTogglePinFolder(area.id)}
                    onDelete={() => promptDeleteFolder(area.id, area.title)}
                    onContextMenu={(event) =>
                      openContextMenu(event, { type: "folder", area })
                    }
                    onDragOver={handleFolderDragOver}
                    onDragEnter={(event) => {
                      event.preventDefault();
                      onFolderDragEnter(area.id);
                    }}
                    onDragLeave={onFolderDragLeave}
                    onDrop={(event) => onFolderDrop(event, area.id)}
                  />
                </motion.div>
              ))}

            {visibleDocuments.map((doc) => (
              <motion.div
                key={`doc-${doc.id}`}
                layout={draggedDocumentId !== doc.id}
                initial={{ opacity: 0, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                transition={CARD_LAYOUT_TRANSITION}
                className="w-full"
              >
                <DocumentCard
                  document={doc}
                  isDragging={draggedDocumentId === doc.id}
                  isDropTarget={
                    canMergeOnHome &&
                    documentDropId === doc.id &&
                    draggedDocumentId !== doc.id
                  }
                  onClick={() => onOpenDocument(doc.id)}
                  onDragStart={
                    (doc.areaId
                      ? areas.find((area) => area.id === doc.areaId)?.origin
                      : undefined) === "invited"
                      ? undefined
                      : onDragStart
                  }
                  onDragEnd={onDragEnd}
                  onDragEnter={
                    canMergeOnHome && draggedDocumentId !== doc.id
                      ? () => setDocumentDropId(doc.id)
                      : undefined
                  }
                  onDragLeave={
                    canMergeOnHome
                      ? () =>
                          setDocumentDropId((current) =>
                            current === doc.id ? null : current,
                          )
                      : undefined
                  }
                  onDrop={
                    canMergeOnHome && draggedDocumentId !== doc.id
                      ? (event) => handleDocumentDrop(event, doc.id)
                      : undefined
                  }
                  onTogglePin={() => onTogglePinDocument(doc.id)}
                  onDelete={() => promptDeleteFile(doc)}
                  onContextMenu={(event) =>
                    openContextMenu(event, { type: "file", document: doc })
                  }
                />
              </motion.div>
            ))}
          </AnimatePresence>
        </div>

        {isEmpty && (
          <div className="mt-8 flex flex-col items-center justify-center py-12 text-center opacity-60">
            <p className="text-[13px] font-bold text-on-surface-variant">
              {folderFilter === "shared" ? "Общих папок пока нет" : "Здесь пока пусто"}
            </p>
            <p className="mt-2 max-w-sm text-[11px] text-on-surface-variant">
              {folderFilter === "shared"
                ? "Поделитесь папкой или примите приглашение — она появится здесь."
                : "Создайте папку, файл или перетащите элементы сюда."}
            </p>
          </div>
        )}

        {isInsideFolder && visibleDocuments.length === 0 && !isDragging && (
          <div className="mt-8 flex flex-col items-center justify-center py-12 text-center opacity-60">
            <p className="text-[13px] font-bold text-on-surface-variant">
              Папка пуста
            </p>
            <p className="mt-2 max-w-sm text-[11px] text-on-surface-variant">
              Добавьте файл или перетащите документ из другой папки.
            </p>
          </div>
        )}
      </div>

      <CreateItemModal
        open={formMode !== null}
        mode={formMode ?? lastFormMode}
        folderTitle={selectedArea?.title}
        maxUploadMb={maxUploadMb}
        onClose={closeCreateModal}
        onSubmit={handleCreateSubmit}
      />

      <AddFromHomeModal
        open={isAddFromHomeOpen}
        folderTitle={selectedArea?.title ?? ""}
        rootDocuments={rootDocuments}
        onClose={() => setIsAddFromHomeOpen(false)}
        onConfirm={handleAddFromHome}
      />

      <DeleteConfirmModal
        open={deleteTarget !== null}
        title={deleteModalTitle}
        description={deleteDescription}
        confirmLabel={deleteConfirmLabel}
        onClose={closeDeleteModal}
        onConfirm={handleConfirmDelete}
      />

      <ShareFolderModal
        open={shareAreaId !== null}
        area={shareTarget}
        onClose={() => setShareAreaId(null)}
        onShare={(userId, displayName) => {
          if (!shareAreaId) return;
          onShareFolder(shareAreaId, userId, displayName);
          setShareAreaId(null);
          showToast(`Приглашение отправлено: ${displayName}`);
        }}
      />

      <ContextMenu
        open={contextMenu !== null}
        x={contextMenu?.x ?? 0}
        y={contextMenu?.y ?? 0}
        items={contextMenuItems}
        onClose={closeContextMenu}
      />

      {toastMessage && (
        <Toast message={toastMessage} onClose={() => setToastMessage(null)} />
      )}
    </div>
  );
}

interface PlaceholderViewProps {
  title: string;
  description: string;
}

export function PlaceholderView({ title, description }: PlaceholderViewProps) {
  return (
    <div className="flex h-full w-full items-center justify-center overflow-y-auto border-r border-border-muted p-6">
      <div className="max-w-sm space-y-2 text-center">
        <h2 className="text-lg font-bold">{title}</h2>
        <p className="text-[13px] text-on-surface-variant opacity-60">{description}</p>
      </div>
    </div>
  );
}

interface SearchViewProps {
  documents: Document[];
  query: string;
  onQueryChange: (query: string) => void;
  onOpenDocument?: (documentId: string) => void;
}

export function SearchView({
  documents,
  query,
  onQueryChange,
  onOpenDocument,
}: SearchViewProps) {
  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return documents;
    return documents.filter(
      (doc) =>
        doc.title.toLowerCase().includes(q) ||
        doc.tag.toLowerCase().includes(q) ||
        doc.dateLabel.toLowerCase().includes(q),
    );
  }, [documents, query]);

  return (
    <div className="relative flex h-full min-h-0 w-full flex-col overflow-hidden px-4 pt-[5px] pb-0 md:pb-4">
      <div className="relative mb-3 max-w-md shrink-0">
        <Icon
          name="search"
          className="pointer-events-none absolute top-1/2 left-3 z-10 -translate-y-1/2 text-[14px] text-on-surface-variant opacity-45"
        />
        <input
          type="search"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder="Поиск документов..."
          className="w-full rounded-full border border-border-muted bg-white py-2.5 pr-4 pl-9 text-base outline-none transition-shadow focus:border-accent-blue/35 focus:ring-2 focus:ring-primary/20 md:py-2 md:text-[12px]"
        />
      </div>
      <div
        data-workspace-scroll="true"
        className="min-h-0 flex-1 overflow-y-auto"
      >
        <div className="workspace-card-grid grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 min-[1920px]:gap-4">
          {results.length > 0 ? (
            results.map((doc) => (
              <DocumentCard
                key={doc.id}
                document={doc}
                onClick={
                  onOpenDocument ? () => onOpenDocument(doc.id) : undefined
                }
              />
            ))
          ) : (
            <p className="col-span-full text-[13px] opacity-50 sm:col-span-3 lg:col-span-4">Ничего не найдено</p>
          )}
        </div>
      </div>
    </div>
  );
}
