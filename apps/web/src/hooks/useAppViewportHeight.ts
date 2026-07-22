import { useEffect } from "react";

/**
 * Syncs CSS `--app-height` and `--keyboard-inset` with the visual viewport.
 *
 * Tracks iOS/Android browser chrome (URL bar show/hide) and soft keyboards so
 * the app shell and fixed overlays fit the visible area instead of the layout
 * viewport.
 */
export function useAppViewportHeight(): void {
  useEffect(() => {
    if (typeof window === "undefined") return;

    const root = document.documentElement;

    const sync = () => {
      const vv = window.visualViewport;
      if (!vv) {
        root.style.removeProperty("--app-height");
        root.style.setProperty("--keyboard-inset", "0px");
        return;
      }

      const height = Math.round(vv.height);
      root.style.setProperty("--app-height", `${height}px`);

      const inset = Math.max(
        0,
        Math.round(window.innerHeight - vv.height - vv.offsetTop),
      );
      root.style.setProperty("--keyboard-inset", `${inset}px`);
    };

    sync();

    const vv = window.visualViewport;
    vv?.addEventListener("resize", sync);
    vv?.addEventListener("scroll", sync);
    window.addEventListener("resize", sync);
    window.addEventListener("orientationchange", sync);

    return () => {
      vv?.removeEventListener("resize", sync);
      vv?.removeEventListener("scroll", sync);
      window.removeEventListener("resize", sync);
      window.removeEventListener("orientationchange", sync);
      root.style.removeProperty("--app-height");
      root.style.removeProperty("--keyboard-inset");
    };
  }, []);
}
