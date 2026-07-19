import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Tracks an HTML5 drag session. Clears only on real dragend / Escape /
 * tab hide — never mutates the drag source in a way that cancels the drag.
 */
export function useDragSession() {
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const draggedIdRef = useRef<string | null>(null);

  const clearDrag = useCallback(() => {
    draggedIdRef.current = null;
    setDraggedId(null);
  }, []);

  const startDrag = useCallback((id: string) => {
    draggedIdRef.current = id;
    // Defer React paint until the browser has locked in the native drag.
    window.requestAnimationFrame(() => {
      if (draggedIdRef.current === id) {
        setDraggedId(id);
      }
    });
  }, []);

  useEffect(() => {
    const endDrag = () => {
      if (draggedIdRef.current) clearDrag();
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") endDrag();
    };

    const onVisibilityChange = () => {
      if (document.hidden) endDrag();
    };

    window.addEventListener("dragend", endDrag, true);
    window.addEventListener("keydown", onKeyDown, true);
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      window.removeEventListener("dragend", endDrag, true);
      window.removeEventListener("keydown", onKeyDown, true);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [clearDrag]);

  return {
    draggedId,
    draggedIdRef,
    isDragging: draggedId !== null,
    startDrag,
    clearDrag,
  };
}
