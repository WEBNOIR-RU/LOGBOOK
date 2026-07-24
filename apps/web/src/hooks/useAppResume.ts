import { useEffect, useRef } from "react";

/**
 * Run a callback when the PWA/tab returns to the foreground after being hidden.
 * Ignores plain window focus while already visible (avoids wiping UI state).
 */
export function useAppResume(onResume: () => void): void {
  const onResumeRef = useRef(onResume);
  onResumeRef.current = onResume;
  const wasHiddenRef = useRef(document.hidden);

  useEffect(() => {
    const handleVisibility = () => {
      const isHidden = document.visibilityState === "hidden";
      if (!isHidden && wasHiddenRef.current) {
        onResumeRef.current();
      }
      wasHiddenRef.current = isHidden;
    };

    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        onResumeRef.current();
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("pageshow", handlePageShow);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("pageshow", handlePageShow);
    };
  }, []);
}
