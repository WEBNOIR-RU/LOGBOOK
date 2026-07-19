import type { DragEvent, MouseEvent } from "react";
import type { Document } from "../../types";
import { Icon } from "../ui/Icon";

interface DocumentCardProps {
  document: Document;
  isDragging?: boolean;
  onClick?: () => void;
  onDelete?: () => void;
  onContextMenu?: (event: MouseEvent<HTMLDivElement>) => void;
  onDragStart?: (documentId: string) => void;
  onDragEnd?: () => void;
}

export function DocumentCard({
  document,
  isDragging,
  onClick,
  onDelete,
  onContextMenu,
  onDragStart,
  onDragEnd,
}: DocumentCardProps) {
  const canDrag = Boolean(onDragStart);

  const handleDragStart = (event: DragEvent<HTMLDivElement>) => {
    if (!canDrag) return;

    event.dataTransfer.effectAllowed = "move";
    // text/plain is the most reliable type across browsers
    event.dataTransfer.setData("text/plain", document.id);
    onDragStart?.(document.id);
  };

  return (
    <div
      className={`group relative aspect-square w-full select-none ${
        isDragging ? "dragging" : ""
      }`}
      draggable={canDrag}
      onDragStart={canDrag ? handleDragStart : undefined}
      onDragEnd={onDragEnd}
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
        className="flex h-full w-full cursor-grab flex-col justify-between rounded-lg border border-black/10 bg-white p-2.5 text-left shadow-sm transition-shadow hover:shadow-md active:cursor-grabbing"
      >
        <div className="pointer-events-none flex items-start justify-between">
          <h4 className="text-[11px] font-bold">{document.dateLabel}</h4>
          <Icon name="north_east" className="text-[14px] text-black" />
        </div>
        <div className="pointer-events-none space-y-0.5">
          <p className="line-clamp-2 text-[10px] font-bold leading-tight">{document.title}</p>
          <p className="text-[7px] font-bold uppercase opacity-50">{document.tag}</p>
        </div>
      </div>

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
          className="absolute right-1 top-1 z-10 flex h-6 w-6 items-center justify-center rounded-full bg-black/50 text-white opacity-0 transition-opacity hover:bg-error group-hover:opacity-100"
          aria-label={`Удалить файл ${document.title}`}
          title="Удалить файл"
        >
          <Icon name="close" className="text-[14px]" />
        </button>
      )}
    </div>
  );
}
