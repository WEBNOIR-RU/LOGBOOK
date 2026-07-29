import { useEffect } from "react";

/** Shrink vs resting height that usually means a soft keyboard, not the URL bar. */
const KEYBOARD_SHRINK_PX = 150;
/** visualViewport inset that indicates an overlaying keyboard. */
const KEYBOARD_INSET_PX = 80;

/**
 * Syncs CSS `--app-height` and `--keyboard-inset` with the visual viewport.
 *
 * Tracks iOS/Android browser chrome (URL bar show/hide) and soft keyboards so
 * the app shell and fixed overlays fit the visible area instead of the layout
 * viewport.
 *
 * Also sets `data-keyboard-open` on `<html>` so fixed chrome (mobile dock)
 * can hide while typing — needed with `interactive-widget=resizes-content`,
 * where `bottom: 0` bars rise above the keyboard.
 */
export function useAppViewportHeight(): void {
  useEffect(() => {
    if (typeof window === "undefined") return;

    const root = document.documentElement;
    let restingHeight = window.innerHeight;

    const sync = () => {
      const vv = window.visualViewport;
      const innerHeight = window.innerHeight;

      if (innerHeight > restingHeight) {
        restingHeight = innerHeight;
      }

      if (!vv) {
        root.style.removeProperty("--app-height");
        root.style.setProperty("--keyboard-inset", "0px");
        root.removeAttribute("data-keyboard-open");
        return;
      }

      const height = Math.round(vv.height);
      root.style.setProperty("--app-height", `${height}px`);

      const inset = Math.max(
        0,
        Math.round(innerHeight - vv.height - vv.offsetTop),
      );
      root.style.setProperty("--keyboard-inset", `${inset}px`);

      // `resizes-content`: layout height shrinks with the keyboard (inset ~0).
      // `resizes-visual` / overlays: inset tracks the keyboard over layout.
      const shrink = Math.max(0, restingHeight - innerHeight);
      const keyboardOpen = inset >= KEYBOARD_INSET_PX || shrink >= KEYBOARD_SHRINK_PX;
      if (keyboardOpen) {
        root.setAttribute("data-keyboard-open", "true");
      } else {
        root.removeAttribute("data-keyboard-open");
      }
    };

    const onOrientationChange = () => {
      restingHeight = window.innerHeight;
      sync();
    };

    sync();

    const vv = window.visualViewport;
    vv?.addEventListener("resize", sync);
    vv?.addEventListener("scroll", sync);
    window.addEventListener("resize", sync);
    window.addEventListener("orientationchange", onOrientationChange);

    return () => {
      vv?.removeEventListener("resize", sync);
      vv?.removeEventListener("scroll", sync);
      window.removeEventListener("resize", sync);
      window.removeEventListener("orientationchange", onOrientationChange);
      root.style.removeProperty("--app-height");
      root.style.removeProperty("--keyboard-inset");
      root.removeAttribute("data-keyboard-open");
    };
  }, []);
}
