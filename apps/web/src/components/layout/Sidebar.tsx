import { useState, type DragEvent } from "react";
import type { NavItem, User } from "../../types";
import { navItems } from "../../data/mock";
import { Icon } from "../ui/Icon";

interface SidebarProps {
  user: User;
  activeNav: NavItem;
  onNavChange: (item: NavItem) => void;
  isDragging?: boolean;
  isWorkspaceDropActive?: boolean;
  onWorkspaceDragOver?: (event: DragEvent<HTMLButtonElement>) => void;
  onWorkspaceDragEnter?: (event: DragEvent<HTMLButtonElement>) => void;
  onWorkspaceDragLeave?: (event: DragEvent<HTMLButtonElement>) => void;
  onWorkspaceDrop?: (event: DragEvent<HTMLButtonElement>) => void;
}

const navIconMap: Record<Exclude<NavItem, "profile" | "support">, string> = {
  areas: "grid_view",
  folders: "domain",
  calendar: "calendar_today",
  search: "history",
};

function userInitials(name: string) {
  return name
    .split(/[\s.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function Sidebar({
  user,
  activeNav,
  onNavChange,
  isDragging,
  isWorkspaceDropActive,
  onWorkspaceDragOver,
  onWorkspaceDragEnter,
  onWorkspaceDragLeave,
  onWorkspaceDrop,
}: SidebarProps) {
  const [isCollapsed, setIsCollapsed] = useState(true);

  const toggleSidebar = () => setIsCollapsed((collapsed) => !collapsed);
  const collapseSidebar = () => setIsCollapsed(true);
  const displayName = user.name || user.fullName;
  const initials = userInitials(user.fullName || user.name);

  return (
    <aside
      id="app-sidebar"
      data-collapsed={isCollapsed ? "true" : "false"}
      className="group/sidebar relative flex h-full w-[180px] shrink-0 flex-col border-r border-transparent bg-gemini-bg px-2 py-4 font-sans text-gemini-text transition-[width] duration-300 ease-gemini data-[collapsed=true]:w-[56px] min-[1920px]:w-[200px] min-[1920px]:data-[collapsed=true]:w-[64px]"
    >
      <div className="group/logo relative mb-6 flex h-10 items-center">
        <button
          id="logo-btn"
          type="button"
          onClick={toggleSidebar}
          className="flex w-full cursor-pointer items-center rounded-full p-1 transition-colors duration-200 group-hover/logo:bg-gemini-hover"
          title="Свернуть / Развернуть меню"
        >
          <div className="relative flex h-8 w-8 shrink-0 items-center justify-center">
            <img
              src="/logo.png"
              alt="ЛОГБУК"
              width={32}
              height={32}
              className="sidebar-logo absolute inset-0 h-8 w-8 rounded-[9px] object-cover"
            />
            <Icon
              name="chevron_right"
              className="expand-arrow absolute text-[14px] text-gemini-muted opacity-0 transition-all duration-300 ease-gemini"
            />
          </div>
          <span className="ml-1.5 overflow-hidden whitespace-nowrap text-sm font-medium tracking-wide transition-[width,opacity,transform] duration-300 ease-gemini group-data-[collapsed=true]/sidebar:ml-0 group-data-[collapsed=true]/sidebar:w-0 group-data-[collapsed=true]/sidebar:-translate-x-2 group-data-[collapsed=true]/sidebar:opacity-0">
            ЛОГБУК
          </span>
        </button>

        <button
          id="collapse-btn"
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            collapseSidebar();
          }}
          className="absolute right-0 flex h-8 w-8 items-center justify-center rounded-full text-gemini-muted transition-all duration-300 ease-gemini group-hover/logo:bg-gemini-hover group-hover/logo:text-gemini-text group-data-[collapsed=true]/sidebar:pointer-events-none group-data-[collapsed=true]/sidebar:scale-50 group-data-[collapsed=true]/sidebar:opacity-0"
          title="Свернуть меню"
          aria-label="Свернуть меню"
        >
          <Icon name="chevron_left" className="text-[14px]" />
        </button>
      </div>

      <nav className="no-scrollbar mt-2 flex flex-1 flex-col gap-1 overflow-y-auto">
        {navItems.map((item) => {
          const isActive = activeNav === item.id;
          const isWorkspaceDrop = item.id === "areas" && isDragging;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavChange(item.id)}
              onDragOver={item.id === "areas" ? onWorkspaceDragOver : undefined}
              onDragEnter={item.id === "areas" ? onWorkspaceDragEnter : undefined}
              onDragLeave={item.id === "areas" ? onWorkspaceDragLeave : undefined}
              onDrop={item.id === "areas" ? onWorkspaceDrop : undefined}
              title={
                isCollapsed
                  ? item.label
                  : item.id === "areas" && isDragging
                    ? "Перетащить на главную"
                    : undefined
              }
              aria-label={item.label}
              aria-current={isActive ? "page" : undefined}
              className={`relative flex w-full items-center overflow-hidden rounded-full p-1 text-gemini-text transition-colors hover:bg-gemini-hover ${
                isActive ? "bg-gemini-hover" : ""
              } ${
                isWorkspaceDrop && isWorkspaceDropActive
                  ? "drop-target-active bg-blue-100 text-[#0b57d0]"
                  : isWorkspaceDrop
                    ? "ring-2 ring-[#0b57d0]/30"
                    : ""
              }`}
            >
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full">
                <Icon
                  name={navIconMap[item.id as Exclude<NavItem, "profile" | "support">]}
                  className="text-[16px] shrink-0"
                />
              </div>
              <span className="overflow-hidden whitespace-nowrap text-[13px] font-normal transition-[width,opacity,transform] duration-300 ease-gemini group-data-[collapsed=true]/sidebar:w-0 group-data-[collapsed=true]/sidebar:-translate-x-2 group-data-[collapsed=true]/sidebar:opacity-0">
                {item.label}
              </span>
              {item.id === "calendar" && (
                <div className="absolute right-2 h-1.5 w-1.5 rounded-full bg-blue-500 transition-opacity duration-300 group-data-[collapsed=true]/sidebar:opacity-0" />
              )}
            </button>
          );
        })}
      </nav>

      <div className="mt-auto flex flex-col gap-1 pt-4">
        <div className="mb-1 h-px w-full bg-gray-200 opacity-100 transition-opacity duration-300 group-data-[collapsed=true]/sidebar:opacity-0" />

        <button
          type="button"
          onClick={() => onNavChange("support")}
          className={`relative flex w-full items-center overflow-hidden rounded-full p-1 text-gemini-text transition-colors hover:bg-gemini-hover ${
            activeNav === "support" ? "bg-gemini-hover" : ""
          }`}
          aria-label="Поддержка"
          title={isCollapsed ? "Поддержка" : undefined}
          aria-current={activeNav === "support" ? "page" : undefined}
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full">
            <Icon name="support" className="text-[16px] shrink-0" />
          </div>
          <span className="overflow-hidden whitespace-nowrap text-[13px] font-normal transition-[width,opacity,transform] duration-300 ease-gemini group-data-[collapsed=true]/sidebar:w-0 group-data-[collapsed=true]/sidebar:-translate-x-2 group-data-[collapsed=true]/sidebar:opacity-0">
            Поддержка
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavChange("profile")}
          className={`relative mt-1 flex w-full items-center overflow-hidden rounded-full p-1 text-gemini-text transition-colors hover:bg-[#e2eaf5] group-data-[collapsed=true]/sidebar:hover:bg-gemini-hover ${
            activeNav === "profile"
              ? "bg-[#e8f0fe]"
              : "bg-[#e8f0fe] group-data-[collapsed=true]/sidebar:bg-transparent"
          }`}
          title={isCollapsed ? displayName : undefined}
          aria-label="Профиль"
          aria-current={activeNav === "profile" ? "page" : undefined}
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full border border-white/20 bg-gradient-to-tr from-purple-500 to-indigo-500 text-white shadow-sm">
            {user.avatarUrl ? (
              <img
                src={user.avatarUrl}
                alt=""
                className="h-full w-full object-cover"
              />
            ) : (
              <span className="text-xs font-bold">{initials}</span>
            )}
          </div>
          <div className="flex flex-col overflow-hidden whitespace-nowrap transition-[width,opacity,transform] duration-300 ease-gemini group-data-[collapsed=true]/sidebar:w-0 group-data-[collapsed=true]/sidebar:-translate-x-2 group-data-[collapsed=true]/sidebar:opacity-0">
            <span className="text-[13px] font-normal leading-tight">
              {displayName}
            </span>
            <span className="mt-0.5 text-[11px] text-gemini-muted">
              Личный аккаунт
            </span>
          </div>
        </button>
      </div>
    </aside>
  );
}
