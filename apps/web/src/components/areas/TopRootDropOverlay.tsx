import type { DragEvent } from "react";
import { Icon } from "../ui/Icon";

interface TopRootDropOverlayProps {
  active: boolean;
  highlighted: boolean;
  onDragOver: (event: DragEvent<HTMLDivElement>) => void;
  onDragEnter: (event: DragEvent<HTMLDivElement>) => void;
  onDragLeave: (event: DragEvent<HTMLDivElement>) => void;
  onDrop: (event: DragEvent<HTMLDivElement>) => void;
}

export function TopRootDropOverlay({
  active,
  highlighted,
  onDragOver,
  onDragEnter,
  onDragLeave,
  onDrop,
}: TopRootDropOverlayProps) {
  return (
    <div
      aria-hidden={!active}
      onDragOver={onDragOver}
      onDragEnter={onDragEnter}
      onDragLeave={(event) => {
        const nextTarget = event.relatedTarget as Node | null;
        if (nextTarget && event.currentTarget.contains(nextTarget)) return;
        onDragLeave(event);
      }}
      onDrop={onDrop}
      className={`absolute inset-x-0 top-0 z-[80] flex h-[90px] items-center justify-center rounded-b-2xl border-2 border-dashed transition-[opacity,transform,background-color,border-color] duration-300 ease-gemini md:left-4 md:right-[5px] ${
        active
          ? "pointer-events-auto translate-y-0 opacity-100"
          : "pointer-events-none -translate-y-2 opacity-0"
      } ${
        highlighted
          ? "border-[#0b57d0] bg-blue-100"
          : "border-blue-300 bg-blue-50/80"
      }`}
    >
      <div
        className={`flex items-center gap-3 rounded-2xl px-6 py-3 transition-colors duration-200 ${
          highlighted ? "bg-white text-[#0b57d0] shadow-sm" : "text-gray-700"
        }`}
      >
        <Icon name="home" filled className="text-2xl" />
        <div>
          <p className="text-sm font-semibold">Переместить на главную</p>
          <p className="mt-0.5 text-[10px] opacity-60">
            Отпустите файл в этой области
          </p>
        </div>
      </div>
    </div>
  );
}
