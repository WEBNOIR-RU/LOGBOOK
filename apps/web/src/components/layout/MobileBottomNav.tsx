import type { NavItem, User } from "../../types";
import { Icon } from "../ui/Icon";

interface MobileBottomNavProps {
  user: User;
  activeNav: NavItem;
  onNavChange: (item: NavItem) => void;
}

const navIconMap: Record<Exclude<NavItem, "profile" | "support">, string> = {
  areas: "grid_view",
  folders: "domain",
  calendar: "calendar_today",
  search: "history",
};

const mobileLabels: Record<Exclude<NavItem, "profile" | "support">, string> = {
  areas: "Область",
  calendar: "Календарь",
  search: "История",
  folders: "Компания",
};

function userInitials(name: string) {
  return name
    .split(/[\s.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function SideNavButton({
  itemId,
  label,
  isActive,
  onSelect,
}: {
  itemId: Exclude<NavItem, "profile" | "support">;
  label: string;
  isActive: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-label={label}
      aria-current={isActive ? "page" : undefined}
      className={`touch-target flex flex-1 flex-col items-center justify-center gap-0.5 py-1.5 transition-colors ${
        isActive ? "text-primary" : "text-gemini-muted"
      }`}
    >
      <span
        className={`relative flex h-8 w-8 items-center justify-center rounded-full transition-colors ${
          isActive ? "bg-gemini-hover" : ""
        }`}
      >
        <Icon name={navIconMap[itemId]} className="text-[18px]" />
        {itemId === "calendar" && (
          <span className="absolute top-1 right-1 h-1.5 w-1.5 rounded-full bg-blue-500" />
        )}
      </span>
      <span className="max-w-full truncate px-0.5 text-[10px] font-medium leading-none">
        {mobileLabels[itemId]}
      </span>
    </button>
  );
}

export function MobileBottomNav({
  user,
  activeNav,
  onNavChange,
}: MobileBottomNavProps) {
  const displayName = user.name || user.fullName;
  const initials = userInitials(user.fullName || user.name);
  const isAreasActive = activeNav === "areas";
  const isProfileActive = activeNav === "profile";

  return (
    <nav
      aria-label="Основная навигация"
      className="safe-x fixed inset-x-0 bottom-0 z-50 flex items-end border-t border-border-muted bg-white/40 backdrop-blur-xl md:hidden"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <SideNavButton
        itemId="calendar"
        label="Календарь"
        isActive={activeNav === "calendar"}
        onSelect={() => onNavChange("calendar")}
      />
      <SideNavButton
        itemId="search"
        label="История"
        isActive={activeNav === "search"}
        onSelect={() => onNavChange("search")}
      />

      <button
        type="button"
        onClick={() => onNavChange("areas")}
        aria-label="Рабочая область"
        aria-current={isAreasActive ? "page" : undefined}
        className={`touch-target flex flex-[1.15] flex-col items-center justify-end gap-1 pb-1.5 transition-colors ${
          isAreasActive ? "text-primary" : "text-gemini-muted"
        }`}
      >
        <span
          className={`flex h-12 w-12 -translate-y-1 items-center justify-center rounded-full border shadow-sm transition-colors ${
            isAreasActive
              ? "border-primary bg-primary text-on-primary"
              : "border-border-muted bg-white text-on-surface"
          }`}
        >
          <Icon name="grid_view" className="text-[22px]" />
        </span>
        <span className="max-w-full truncate px-0.5 text-[10px] font-bold leading-none">
          Область
        </span>
      </button>

      <SideNavButton
        itemId="folders"
        label="Компания"
        isActive={activeNav === "folders"}
        onSelect={() => onNavChange("folders")}
      />

      <button
        type="button"
        onClick={() => onNavChange("profile")}
        aria-label="Профиль"
        aria-current={isProfileActive ? "page" : undefined}
        className={`touch-target flex flex-1 flex-col items-center justify-center gap-0.5 py-1.5 transition-colors ${
          isProfileActive ? "text-primary" : "text-gemini-muted"
        }`}
        title={displayName}
      >
        <span
          className={`flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-gradient-to-tr from-purple-500 to-indigo-500 text-white shadow-sm ${
            isProfileActive ? "ring-2 ring-primary/20" : ""
          }`}
        >
          <span className="text-[10px] font-bold">{initials}</span>
        </span>
        <span className="max-w-full truncate px-0.5 text-[10px] font-medium leading-none">
          Профиль
        </span>
      </button>
    </nav>
  );
}
