import { useEffect, useRef } from "react";

/**
 * Run a callback when the PWA/tab returns to the foreground.
 */
export function useAppResume(onResume: () => void): void {
  const onResumeRef = useRef(onResume);
  onResumeRef.current = onResume;

  useEffect(() => {
    const handleResume = () => {
      if (document.visibilityState !== "visible") return;
      onResumeRef.current();
    };

    document.addEventListener("visibilitychange", handleResume);
    window.addEventListener("focus", handleResume);
    return () => {
      document.removeEventListener("visibilitychange", handleResume);
      window.removeEventListener("focus", handleResume);
    };
  }, []);
}
