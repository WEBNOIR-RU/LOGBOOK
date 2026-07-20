import { useState, type DragEvent, type MouseEvent } from "react";
import type { Document } from "../../types";
import { Icon } from "../ui/Icon";

interface DocumentCardProps {
  document: Document;
  isDragging?: boolean;
  isDropTarget?: boolean;
  onClick?: () => void;
  onTogglePin?: () => void;
  onDelete?: () => void;
  onContextMenu?: (event: MouseEvent<HTMLDivElement>) => void;
  onDragStart?: (documentId: string) => void;
  onDragEnd?: () => void;
  onDragOver?: (event: DragEvent<HTMLDivElement>) => void;
  onDragEnter?: (event: DragEvent<HTMLDivElement>) => void;
  onDragLeave?: (event: DragEvent<HTMLDivElement>) => void;
  onDrop?: (event: DragEvent<HTMLDivElement>) => void;
}

export function DocumentCard({
  document,
  isDragging,
  isDropTarget,
  onClick,
  onTogglePin,
  onDelete,
  onContextMenu,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDragEnter,
  onDragLeave,
  onDrop,
}: DocumentCardProps) {
  const canDrag = Boolean(onDragStart);
  const canReceiveDrop = Boolean(onDrop);
  const isPinned = Boolean(document.pinned);
  const [isHovered, setIsHovered] = useState(false);

  const handleDragStart = (event: DragEvent<HTMLDivElement>) => {
    if (!canDrag) return;

    event.dataTransfer.effectAllowed = "move";
    // text/plain is the most reliable type across browsers
    event.dataTransfer.setData("text/plain", document.id);
    onDragStart?.(document.id);
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    if (!canReceiveDrop) return;
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = "move";
    onDragOver?.(event);
  };

  return (
    <div
      className={`group relative aspect-square w-full select-none rounded-lg transition-shadow duration-200 ${
        isDragging ? "dragging" : ""
      } ${isDropTarget ? "drag-over" : ""}`}
      draggable={canDrag}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onDragStart={canDrag ? handleDragStart : undefined}
      onDragEnd={onDragEnd}
      onDragOver={handleDragOver}
      onDragEnter={
        canReceiveDrop
          ? (event) => {
              event.preventDefault();
              event.stopPropagation();
              onDragEnter?.(event);
            }
          : undefined
      }
      onDragLeave={
        canReceiveDrop
          ? (event) => {
              const next = event.relatedTarget as Node | null;
              if (next && event.currentTarget.contains(next)) return;
              onDragLeave?.(event);
            }
          : undefined
      }
      onDrop={
        canReceiveDrop
          ? (event) => {
              event.preventDefault();
              event.stopPropagation();
              onDrop?.(event);
            }
          : undefined
      }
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
        onKeyDown={
          onClick
            ? (event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onClick();
                }
              }
            : undefined
        }
        className={`flex h-full w-full cursor-grab flex-col justify-between rounded-lg border bg-white p-2.5 text-left shadow-sm transition-shadow hover:shadow-md active:cursor-grabbing min-[1920px]:p-3 ${
          isDropTarget
            ? "border-[#0b57d0]/50 ring-2 ring-[#0b57d0]/25"
            : isPinned
              ? "border-primary/20"
              : "border-black/10"
        }`}
      >
        <div className="pointer-events-none flex items-start justify-between gap-1">
          <h4 className="min-w-0 truncate text-[15px] font-bold leading-none min-[1920px]:text-[17px]">
            {document.dateLabel}
          </h4>
          {!isPinned && (
            <Icon
              name="north_east"
              className="shrink-0 text-[15px] text-black min-[1920px]:text-[17px]"
            />
          )}
        </div>
        <div className="pointer-events-none min-w-0 space-y-1">
          <p className="line-clamp-2 break-words text-[12px] font-medium leading-snug min-[1920px]:text-[13px]">
            {document.title}
          </p>
          <p className="truncate text-[9px] font-medium uppercase opacity-50 min-[1920px]:text-[10px]">
            {isDropTarget ? "Создать папку" : document.tag}
          </p>
        </div>
      </div>

      {(onTogglePin || onDelete) && (
        <div className="absolute right-1 top-1 z-10 flex items-center gap-1">
          {onTogglePin && (
            <button
              type="button"
              draggable={false}
              onDragStart={(event) => event.preventDefault()}
              onMouseDown={(event) => event.stopPropagation()}
              onClick={(event) => {
                event.stopPropagation();
                onTogglePin();
              }}
              className={[
                "flex h-6 w-6 items-center justify-center rounded-full transition-colors",
                isPinned
                  ? isHovered
                    ? "bg-black/50 text-white opacity-100"
                    : "bg-transparent text-primary opacity-100"
                  : isHovered
                    ? "bg-black/50 text-white opacity-100"
                    : "bg-black/50 text-white opacity-0",
              ].join(" ")}
              aria-label={
                isPinned
                  ? `Открепить файл ${document.title}`
                  : `Закрепить файл ${document.title}`
              }
              title={isPinned ? "Открепить" : "Закрепить"}
            >
              <Icon
                name={isPinned ? "pin_fill" : "pin"}
                className="text-[13px]"
              />
            </button>
          )}
          {onDelete && (
            <button
              type="button"
              draggable={false}
              onDragStart={(event) => event.preventDefault()}
              onMouseDown={(event) => event.stopPropagation()}
              onClick={(event) => {
                event.stopPropagation();
                onDelete();
              }}
              className={[
                "flex h-6 w-6 items-center justify-center rounded-full bg-black/50 text-white transition-opacity hover:bg-error",
                isHovered ? "opacity-100" : "opacity-0",
              ].join(" ")}
              aria-label={`Удалить файл ${document.title}`}
              title="Удалить файл"
            >
              <Icon name="close" className="text-[14px]" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
