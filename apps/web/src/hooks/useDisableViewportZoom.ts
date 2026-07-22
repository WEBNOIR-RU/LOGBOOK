import { useEffect } from "react";

/**
 * Hard-blocks mobile viewport zoom.
 *
 * Modern iOS/Android often ignore `user-scalable=no` / `maximum-scale` for
 * accessibility, so we also cancel pinch gestures, multi-touch moves, and
 * ctrl/meta + wheel zoom.
 */
export function useDisableViewportZoom(): void {
  useEffect(() => {
    if (typeof document === "undefined") return;

    const prevent = (event: Event) => {
      event.preventDefault();
    };

    const onTouchMove = (event: TouchEvent) => {
      if (event.touches.length > 1) {
        event.preventDefault();
      }
    };

    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey || event.metaKey) {
        event.preventDefault();
      }
    };

    // iOS Safari gesture API (non-standard).
    document.addEventListener("gesturestart", prevent, { passive: false });
    document.addEventListener("gesturechange", prevent, { passive: false });
    document.addEventListener("gestureend", prevent, { passive: false });
    document.addEventListener("touchmove", onTouchMove, { passive: false });
    document.addEventListener("wheel", onWheel, { passive: false });

    return () => {
      document.removeEventListener("gesturestart", prevent);
      document.removeEventListener("gesturechange", prevent);
      document.removeEventListener("gestureend", prevent);
      document.removeEventListener("touchmove", onTouchMove);
      document.removeEventListener("wheel", onWheel);
    };
  }, []);
}
