import { useEffect } from "react";

let lockCount = 0;
const lockedScrollables = new Map<
  HTMLElement,
  { overflow: string; overflowY: string }
>();

/** True when the event target is inside a scroll-exempt overlay (dialog/sheet/menu). */
export function isInsideScrollExempt(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(
    target.closest(
      '[role="dialog"], [role="menu"], [data-scroll-lock-exempt]',
    ),
  );
}

function preventBackgroundTouch(event: TouchEvent) {
  if (isInsideScrollExempt(event.target)) return;
  event.preventDefault();
}

function preventBackgroundWheel(event: WheelEvent) {
  if (isInsideScrollExempt(event.target)) return;
  event.preventDefault();
}

function collectScrollables(): HTMLElement[] {
  const nodes = document.querySelectorAll<HTMLElement>(
    [
      "[data-workspace-scroll]",
      ".custom-scrollbar",
      ".calendar-scrollbar",
      ".no-scrollbar",
      ".overflow-y-auto",
      "[class*='overflow-y-auto']",
    ].join(","),
  );
  return Array.from(nodes).filter((el) => {
    // Never lock scroll containers inside dialogs/sheets — chat list must stay live.
    if (isInsideScrollExempt(el)) {
      return false;
    }
    const style = window.getComputedStyle(el);
    return (
      style.overflowY === "auto" ||
      style.overflowY === "scroll" ||
      style.overflow === "auto" ||
      style.overflow === "scroll"
    );
  });
}

function applyScrollLock() {
  if (lockCount === 1) {
    document.documentElement.style.overflow = "hidden";
    document.body.style.overflow = "hidden";
    document.documentElement.classList.add("scroll-locked");

    for (const el of collectScrollables()) {
      if (lockedScrollables.has(el)) continue;
      lockedScrollables.set(el, {
        overflow: el.style.overflow,
        overflowY: el.style.overflowY,
      });
      el.style.overflow = "hidden";
      el.style.overflowY = "hidden";
    }

    document.addEventListener("touchmove", preventBackgroundTouch, {
      passive: false,
    });
    document.addEventListener("wheel", preventBackgroundWheel, {
      passive: false,
    });
  }
}

function releaseScrollLock() {
  if (lockCount > 0) return;

  document.documentElement.style.overflow = "";
  document.body.style.overflow = "";
  document.documentElement.classList.remove("scroll-locked");

  for (const [el, prev] of lockedScrollables) {
    el.style.overflow = prev.overflow;
    el.style.overflowY = prev.overflowY;
  }
  lockedScrollables.clear();

  document.removeEventListener("touchmove", preventBackgroundTouch);
  document.removeEventListener("wheel", preventBackgroundWheel);
}

/**
 * Locks page/app scroll while overlays (modals, sheets) are open.
 * Uses a ref-count so nested dialogs stay locked until the last one closes.
 * Chat / sheet lists marked with role=dialog or data-scroll-lock-exempt stay scrollable.
 */
export function useScrollLock(locked: boolean): void {
  useEffect(() => {
    if (!locked || typeof document === "undefined") return;

    lockCount += 1;
    applyScrollLock();

    return () => {
      lockCount = Math.max(0, lockCount - 1);
      releaseScrollLock();
    };
  }, [locked]);
}
