import { useEffect, useState } from "react";

/** Matches Tailwind `md` breakpoint (max-width below 768px). */
export const MOBILE_VIEWPORT_QUERY = "(max-width: 767.98px)";

/**
 * Returns true when the viewport is below the `md` breakpoint.
 * Shared by toolbars, context menus, and other mobile layout forks.
 */
export function useIsMobileViewport(): boolean {
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== "undefined"
      ? window.matchMedia(MOBILE_VIEWPORT_QUERY).matches
      : false,
  );

  useEffect(() => {
    const media = window.matchMedia(MOBILE_VIEWPORT_QUERY);
    const onChange = () => setIsMobile(media.matches);
    onChange();
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  return isMobile;
}
