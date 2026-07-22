import type { DragEvent, KeyboardEvent, MouseEvent } from "react";
import { getAreaDisplaySubtitle } from "../../lib/archive";
import type { Area } from "../../types";
import { Icon } from "../ui/Icon";

interface PreviewDocCardProps {
  className?: string;
}

function PreviewDocCard({ className = "" }: PreviewDocCardProps) {
  return (
    <div
      className={`flex flex-col justify-start rounded-md border border-black/[0.06] bg-white px-2 pb-2 pt-1 shadow-sm ${className}`}
    >
      <div className="space-y-[3px]">
        <div className="h-[2px] w-full rounded-full bg-black/12" />
        <div className="h-[2px] w-[85%] rounded-full bg-black/8" />
        <div className="h-[2px] w-[65%] rounded-full bg-black/6" />
      </div>
    </div>
  );
}

interface FolderCardProps {
  area: Area;
  isSelected?: boolean;
  isDropTarget?: boolean;
  onClick?: () => void;
  onTogglePin?: () => void;
  onDelete?: () => void;
  onContextMenu?: (event: MouseEvent<HTMLElement>) => void;
  onDragOver?: (event: DragEvent<HTMLDivElement>) => void;
  onDragEnter?: (event: DragEvent<HTMLDivElement>) => void;
  onDragLeave?: (event: DragEvent<HTMLDivElement>) => void;
  onDrop?: (event: DragEvent<HTMLDivElement>) => void;
}

export function FolderCard({
  area,
  isSelected,
  isDropTarget,
  onClick,
  onTogglePin,
  onDelete,
  onContextMenu,
  onDragOver,
  onDragEnter,
  onDragLeave,
  onDrop,
}: FolderCardProps) {
  const [leftDoc, centerDoc, rightDoc] = area.previewDocs;
  const isShared = area.visibility === "shared";
  const isPinned = Boolean(area.pinned);
  const accessLabel = area.origin === "invited" ? "Участник" : "Общая";
  const displaySubtitle = getAreaDisplaySubtitle(area);
  const deleteLabel =
    area.origin === "invited" ? "Покинуть папку" : "Удалить папку";
  const canReceiveDrop = area.origin !== "invited" && Boolean(onDrop);

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!onClick) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onClick();
    }
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    if (!canReceiveDrop) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    onDragOver?.(event);
  };

  return (
    <div
      className={`group relative aspect-square w-full rounded-xl transition-shadow duration-200 ${
        isSelected ? "ring-2 ring-primary ring-offset-2" : ""
      } ${isDropTarget ? "drag-over" : ""}`}
      onDragOver={canReceiveDrop ? handleDragOver : undefined}
      onDragEnter={canReceiveDrop ? onDragEnter : undefined}
      onDragLeave={
        canReceiveDrop
          ? (event) => {
              const next = event.relatedTarget as Node | null;
              if (next && event.currentTarget.contains(next)) return;
              onDragLeave?.(event);
            }
          : undefined
      }
      onDrop={canReceiveDrop ? onDrop : undefined}
      onContextMenu={(event) => {
        if (!onContextMenu) return;
        event.preventDefault();
        event.stopPropagation();
        onContextMenu(event);
      }}
    >
      <div
        role={onClick ? "button" : undefined}
        tabIndex={onClick ? 0 : undefined}
        onClick={onClick}
        onKeyDown={onClick ? handleKeyDown : undefined}
        className="relative h-full w-full cursor-pointer text-left"
        aria-label={`Открыть папку ${area.title}${isShared ? `, ${accessLabel.toLowerCase()}` : ""}`}
        aria-pressed={onClick ? isSelected : undefined}
      >
        <div
          className={`folder-shell absolute inset-0 overflow-hidden rounded-xl border-2 ${
            isShared ? "folder-shell-shared border-primary/45" : "border-white/25"
          }`}
        >
          {isShared && (
            <span className="folder-shared-tab" aria-hidden="true" />
          )}

          <div
            className="absolute inset-0 bg-cover bg-center"
            style={{ backgroundImage: `url('${area.coverUrl}')` }}
            aria-hidden="true"
          />
          <div className="absolute inset-0 bg-black/20" aria-hidden="true" />

          <div className="folder-dots relative z-10 mx-3 mt-2.5 h-5 shrink-0" aria-hidden="true" />

          {isShared && (
            <div className="absolute top-2 left-1/2 z-20 flex -translate-x-1/2 items-center">
              <span className="flex items-center gap-1 rounded-md bg-black/95 px-1.5 py-0.5 text-white">
                <Icon name="people" className="text-[10px] opacity-90" />
                <span className="text-[8px] font-medium leading-none tracking-wide">
                  {accessLabel}
                </span>
              </span>
            </div>
          )}

          <div className="absolute inset-x-0 top-[25px] z-10 flex h-[50px] items-end justify-center space-x-[-12px] px-3">
            {leftDoc && (
              <PreviewDocCard className="h-full w-[42%] origin-bottom -rotate-[4deg] transition-transform group-hover:-translate-y-0.5" />
            )}
            {centerDoc && (
              <PreviewDocCard className="z-10 h-[60px] w-[45%] origin-bottom transition-transform group-hover:-translate-y-1.5" />
            )}
            {rightDoc && (
              <PreviewDocCard className="h-full w-[42%] origin-bottom rotate-[4deg] transition-transform group-hover:-translate-y-0.5" />
            )}
          </div>

          <div className="folder-bg folder-shape absolute inset-x-0 bottom-0 top-[30%] z-20 flex flex-col justify-end p-3 min-[1920px]:p-3.5">
            <div className="mb-auto space-y-0.5 pt-1">
              <p className="text-[11px] font-bold leading-tight text-white drop-shadow-sm min-[1920px]:text-[13px]">
                {area.title}
              </p>
              <p className="text-[8px] text-white/55 min-[1920px]:text-[10px]">
                {displaySubtitle}
              </p>
            </div>
            <div className={`flex items-baseline space-x-1 ${onContextMenu ? "pr-9 md:pr-0" : ""}`}>
              <span className="text-xl font-bold leading-none text-white drop-shadow-sm min-[1920px]:text-2xl">
                {area.fileCount}
              </span>
              <span className="text-[7px] text-white/55 min-[1920px]:text-[9px]">файлов</span>
            </div>
          </div>
        </div>
      </div>

      {onTogglePin && (
        <button
          type="button"
          draggable={false}
          onDragStart={(event) => event.preventDefault()}
          onClick={(event) => {
            event.stopPropagation();
            onTogglePin();
          }}
          className={`card-action-reveal absolute left-1 top-1 z-30 hidden h-8 w-8 items-center justify-center rounded-full text-white transition-all md:flex md:h-6 md:w-6 ${
            isPinned
              ? "opacity-100 group-hover:bg-black/50"
              : "opacity-0 group-hover:bg-black/50 group-hover:opacity-100"
          }`}
          aria-label={
            isPinned
              ? `Открепить папку ${area.title}`
              : `Закрепить папку ${area.title}`
          }
          title={isPinned ? "Открепить" : "Закрепить"}
        >
          <Icon name={isPinned ? "pin_fill" : "pin"} className="text-[14px]" />
        </button>
      )}

      {onDelete && (
        <button
          type="button"
          draggable={false}
          onDragStart={(event) => event.preventDefault()}
          onClick={(event) => {
            event.stopPropagation();
            onDelete();
          }}
          className="card-action-reveal absolute right-1 top-1 z-30 hidden h-8 w-8 items-center justify-center rounded-full bg-black/50 text-white opacity-0 transition-opacity hover:bg-error group-hover:opacity-100 md:flex md:h-6 md:w-6"
          aria-label={`${deleteLabel} ${area.title}`}
          title={deleteLabel}
        >
          <Icon name="delete" className="text-[14px]" />
        </button>
      )}

      {onContextMenu && (
        <button
          type="button"
          draggable={false}
          onDragStart={(event) => event.preventDefault()}
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            onContextMenu(event);
          }}
          className="absolute bottom-1.5 right-1.5 z-30 flex h-8 w-8 items-center justify-center text-white transition-colors active:text-black md:hidden"
          aria-label={`Меню папки ${area.title}`}
          title="Меню"
        >
          <Icon name="settings" className="text-[16px] drop-shadow-sm" />
        </button>
      )}
    </div>
  );
}
