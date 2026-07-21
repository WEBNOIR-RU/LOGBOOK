import { useState, type DragEvent, type MouseEvent } from "react";
import type { Document } from "../../types";
import { Icon } from "../ui/Icon";

interface DocumentCardProps {
  document: Document;
  /** company — более «корпоративная» карточка (холодный тон) */
  tone?: "personal" | "company";
  isDragging?: boolean;
  isDropTarget?: boolean;
  onClick?: () => void;
  onTogglePin?: () => void;
  onDelete?: () => void;
  onContextMenu?: (event: MouseEvent<HTMLElement>) => void;
  onDragStart?: (documentId: string) => void;
  onDragEnd?: () => void;
  onDragOver?: (event: DragEvent<HTMLDivElement>) => void;
  onDragEnter?: (event: DragEvent<HTMLDivElement>) => void;
  onDragLeave?: (event: DragEvent<HTMLDivElement>) => void;
  onDrop?: (event: DragEvent<HTMLDivElement>) => void;
}

export function DocumentCard({
  document,
  tone = "personal",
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
  const isCompany = tone === "company";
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
        className={`flex h-full w-full cursor-grab flex-col justify-between border p-2.5 text-left shadow-sm transition-shadow hover:shadow-md active:cursor-grabbing min-[1920px]:p-3 ${
          isCompany
            ? "rounded-md bg-gradient-to-b from-blue-50/40 to-white"
            : "rounded-lg bg-white"
        } ${
          isDropTarget
            ? "border-[#0b57d0]/50 ring-2 ring-[#0b57d0]/25"
            : isPinned
              ? isCompany
                ? "border-blue-200/70"
                : "border-primary/20"
              : isCompany
                ? "border-blue-100/80"
                : "border-black/10"
        }`}
      >
        <div className="pointer-events-none flex items-start justify-between gap-1">
          <h4
            className={`min-w-0 truncate text-[15px] font-bold leading-none min-[1920px]:text-[17px] ${
              isCompany ? "tracking-tight text-on-surface" : ""
            }`}
          >
            {document.dateLabel}
          </h4>
          {!isPinned && (
            <Icon
              name="north_east"
              className={`shrink-0 text-[15px] min-[1920px]:text-[17px] ${
                isCompany ? "text-on-surface" : "text-black"
              }`}
            />
          )}
        </div>
        <div className={`pointer-events-none min-w-0 space-y-1 ${onContextMenu ? "pr-9 md:pr-0" : ""}`}>
          <p
            className={`line-clamp-2 break-words text-[12px] leading-snug min-[1920px]:text-[13px] ${
              isCompany ? "font-semibold text-on-surface" : "font-medium"
            }`}
          >
            {document.title}
          </p>
          <p
            className={`truncate text-[9px] font-medium uppercase min-[1920px]:text-[10px] ${
              isCompany
                ? "tracking-[0.08em] text-on-surface-variant opacity-50"
                : "opacity-50"
            }`}
          >
            {isDropTarget ? "Создать папку" : document.tag}
          </p>
        </div>
      </div>

      {(onTogglePin || onDelete) && (
        <div className="absolute right-1 top-1 z-10 hidden items-center gap-1 md:flex">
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
                "card-action-reveal flex h-8 w-8 items-center justify-center rounded-full transition-colors md:h-6 md:w-6",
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
                "card-action-reveal flex h-8 w-8 items-center justify-center rounded-full bg-black/50 text-white transition-opacity hover:bg-error md:h-6 md:w-6",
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

      {onContextMenu && (
        <button
          type="button"
          draggable={false}
          onDragStart={(event) => event.preventDefault()}
          onMouseDown={(event) => event.stopPropagation()}
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            onContextMenu(event);
          }}
          className="absolute bottom-1.5 right-1.5 z-20 flex h-8 w-8 items-center justify-center text-black transition-colors active:text-black/40 md:hidden"
          aria-label={`Меню файла ${document.title}`}
          title="Меню"
        >
          <Icon name="settings" className="text-[16px]" />
        </button>
      )}
    </div>
  );
}
