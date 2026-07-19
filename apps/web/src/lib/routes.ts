import type { NavItem } from "../types";

export const PROFILE_TABS = [
  "info",
  "security",
  "company",
  "plans",
  "history",
] as const;

export type ProfileTab = (typeof PROFILE_TABS)[number];

export function isProfileTab(value: string | undefined): value is ProfileTab {
  return PROFILE_TABS.includes(value as ProfileTab);
}

export function pathForNav(nav: NavItem, areaId?: string | null): string {
  switch (nav) {
    case "areas":
      return areaId ? `/folder/${areaId}` : "/";
    case "folders":
      return "/company";
    case "calendar":
      return "/calendar";
    case "search":
      return "/history";
    case "support":
      return "/support";
    case "profile":
      return "/profile/info";
    default:
      return "/";
  }
}

export function navFromPathname(pathname: string): NavItem {
  if (pathname.startsWith("/profile")) return "profile";
  if (pathname.startsWith("/support")) return "support";
  if (pathname.startsWith("/company")) return "folders";
  if (pathname.startsWith("/calendar")) return "calendar";
  if (pathname.startsWith("/history")) return "search";
  return "areas";
}
