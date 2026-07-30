import { useEffect } from "react";

import {
  applyAppViewportMetrics,
  clearAppViewportMetrics,
  computeAppViewportMetrics,
  isDialogFormFocusTarget,
} from "../lib/appViewport";

/**
 * Syncs CSS `--app-height`, `--app-offset-top`, and `--keyboard-inset`
 * with the visual viewport.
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
    let focusRaf = 0;

    const sync = () => {
      const metrics = computeAppViewportMetrics({
        innerHeight: window.innerHeight,
        restingHeight,
        visualViewport: window.visualViewport,
      });
      restingHeight = metrics.nextRestingHeight;
      applyAppViewportMetrics(root, metrics);
    };

    const onOrientationChange = () => {
      restingHeight = window.innerHeight;
      sync();
    };

    /** Re-sync after iOS/PWA settles visualViewport on input focus. */
    const onFocusIn = (event: FocusEvent) => {
      if (!isDialogFormFocusTarget(event.target)) return;
      if (focusRaf) window.cancelAnimationFrame(focusRaf);
      focusRaf = window.requestAnimationFrame(() => {
        focusRaf = window.requestAnimationFrame(() => {
          focusRaf = 0;
          sync();
        });
      });
    };

    sync();

    const vv = window.visualViewport;
    vv?.addEventListener("resize", sync);
    vv?.addEventListener("scroll", sync);
    window.addEventListener("resize", sync);
    window.addEventListener("orientationchange", onOrientationChange);
    document.addEventListener("focusin", onFocusIn);

    return () => {
      vv?.removeEventListener("resize", sync);
      vv?.removeEventListener("scroll", sync);
      window.removeEventListener("resize", sync);
      window.removeEventListener("orientationchange", onOrientationChange);
      document.removeEventListener("focusin", onFocusIn);
      if (focusRaf) window.cancelAnimationFrame(focusRaf);
      clearAppViewportMetrics(root);
    };
  }, []);
}
