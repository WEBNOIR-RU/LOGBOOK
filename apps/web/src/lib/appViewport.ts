/** Shrink vs resting height that usually means a soft keyboard, not the URL bar. */
export const KEYBOARD_SHRINK_PX = 150;
/** visualViewport inset that indicates an overlaying keyboard. */
export const KEYBOARD_INSET_PX = 80;

export interface VisualViewportLike {
  height: number;
  offsetTop: number;
}

export interface AppViewportMetrics {
  /** CSS pixel height for `--app-height`, or null to clear. */
  appHeightPx: number | null;
  appOffsetTopPx: number;
  keyboardInsetPx: number;
  keyboardOpen: boolean;
  nextRestingHeight: number;
}

/**
 * Pure viewport sync used by `useAppViewportHeight`.
 * Keeps CSS vars aligned with the visible area (keyboard + browser chrome).
 */
export function computeAppViewportMetrics(input: {
  innerHeight: number;
  restingHeight: number;
  visualViewport: VisualViewportLike | null | undefined;
}): AppViewportMetrics {
  const { innerHeight, visualViewport: vv } = input;
  let nextRestingHeight = input.restingHeight;
  if (innerHeight > nextRestingHeight) {
    nextRestingHeight = innerHeight;
  }

  if (!vv) {
    return {
      appHeightPx: null,
      appOffsetTopPx: 0,
      keyboardInsetPx: 0,
      keyboardOpen: false,
      nextRestingHeight,
    };
  }

  const appHeightPx = Math.round(vv.height);
  const appOffsetTopPx = Math.max(0, Math.round(vv.offsetTop));
  const keyboardInsetPx = Math.max(
    0,
    Math.round(innerHeight - vv.height - vv.offsetTop),
  );
  const shrink = Math.max(0, nextRestingHeight - innerHeight);
  const keyboardOpen =
    keyboardInsetPx >= KEYBOARD_INSET_PX || shrink >= KEYBOARD_SHRINK_PX;

  return {
    appHeightPx,
    appOffsetTopPx,
    keyboardInsetPx,
    keyboardOpen,
    nextRestingHeight,
  };
}

/** Apply computed metrics to the document element. */
export function applyAppViewportMetrics(
  root: HTMLElement,
  metrics: AppViewportMetrics,
): void {
  if (metrics.appHeightPx == null) {
    root.style.removeProperty("--app-height");
  } else {
    root.style.setProperty("--app-height", `${metrics.appHeightPx}px`);
  }
  root.style.setProperty("--app-offset-top", `${metrics.appOffsetTopPx}px`);
  root.style.setProperty("--keyboard-inset", `${metrics.keyboardInsetPx}px`);
  if (metrics.keyboardOpen) {
    root.setAttribute("data-keyboard-open", "true");
  } else {
    root.removeAttribute("data-keyboard-open");
  }
}

export function clearAppViewportMetrics(root: HTMLElement): void {
  root.style.removeProperty("--app-height");
  root.style.removeProperty("--app-offset-top");
  root.style.removeProperty("--keyboard-inset");
  root.removeAttribute("data-keyboard-open");
}

/** True when focus target is a form field inside a dialog/sheet. */
export function isDialogFormFocusTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (!target.matches("input, textarea, select, [contenteditable='true']")) {
    return false;
  }
  return Boolean(target.closest('[role="dialog"], [data-scroll-lock-exempt]'));
}
