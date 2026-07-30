import { useEffect, useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "motion/react";
import { api } from "../lib/api";
import { clearTokens, getRefreshToken } from "../lib/auth";
import type { Me } from "../lib/api";

const NAV = [
  { to: "/", label: "Обзор", icon: "bi-speedometer2", end: true },
  { to: "/users", label: "Пользователи", icon: "bi-people" },
  { to: "/plans", label: "Тарифы", icon: "bi-tags" },
  { to: "/announcements", label: "Объявления", icon: "bi-megaphone" },
  { to: "/feedback", label: "Обратная связь", icon: "bi-hand-thumbs-up" },
  { to: "/database", label: "База данных", icon: "bi-diagram-3" },
  { to: "/sql", label: "SQL", icon: "bi-terminal" },
  { to: "/backups", label: "Бэкапы", icon: "bi-hdd" },
  { to: "/audit", label: "Аудит", icon: "bi-journal-text" },
] as const;

const COLLAPSE_KEY = "admin_sidebar_collapsed";

type Props = {
  me: Me;
  onLogout: () => void;
};

export function AdminLayout({ me, onLogout }: Props) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(COLLAPSE_KEY) === "1";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth > 900) setOpen(false);
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(COLLAPSE_KEY, collapsed ? "1" : "0");
    } catch {
      /* ignore */
    }
  }, [collapsed]);

  async function logout() {
    try {
      await api("/auth/logout", {
        method: "POST",
        body: JSON.stringify({ refresh_token: getRefreshToken() }),
      });
    } catch {
      /* ignore */
    }
    clearTokens();
    onLogout();
    navigate("/login", { replace: true });
  }

  const nav = (
    <>
      <nav className="admin-nav flex flex-col gap-0.5 flex-1">
        {NAV.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={"end" in item ? item.end : false}
            className={({ isActive }) => (isActive ? "active" : undefined)}
            title={item.label}
            onClick={() => setOpen(false)}
          >
            <i className={`bi ${item.icon}`} aria-hidden />
            <span className="nav-label">{item.label}</span>
          </NavLink>
        ))}
      </nav>
      <div className="text-xs text-secondary space-y-2 pt-3 sidebar-footer">
        <div className="truncate sidebar-email">{me.email}</div>
        <button type="button" className="btn btn-ghost w-full text-xs" onClick={logout}>
          <i className="bi bi-box-arrow-right" aria-hidden />
          <span className="nav-label">Выйти</span>
        </button>
      </div>
    </>
  );

  return (
    <div
      className={`admin-shell mesh-gradient ${collapsed ? "sidebar-collapsed" : ""}`}
    >
      <aside className="admin-sidebar desktop-only">
        <div className="flex items-center gap-2 mb-1 sidebar-brand">
          <img src="/logo.png" alt="" className="h-7 w-7 object-contain shrink-0" />
          <div className="leading-tight nav-label min-w-0">
            <div className="text-sm font-bold tracking-wide">ЛОГБУК</div>
            <div className="text-[11px] text-secondary">Admin</div>
          </div>
          <button
            type="button"
            className="btn btn-ghost text-xs ml-auto shrink-0 sidebar-toggle"
            aria-label={collapsed ? "Развернуть меню" : "Свернуть меню"}
            title={collapsed ? "Развернуть" : "Свернуть"}
            onClick={() => setCollapsed((c) => !c)}
          >
            <i
              className={`bi ${collapsed ? "bi-chevron-right" : "bi-chevron-left"}`}
              aria-hidden
            />
          </button>
        </div>
        {nav}
      </aside>

      <div className="admin-mobile-bar mobile-only">
        <button
          type="button"
          className="btn btn-ghost text-sm"
          aria-label="Меню"
          onClick={() => setOpen(true)}
        >
          <i className="bi bi-list text-lg" />
        </button>
        <div className="font-bold text-sm tracking-wide">ЛОГБУК Admin</div>
        <div className="w-10" />
      </div>

      <AnimatePresence>
        {open ? (
          <>
            <motion.div
              className="mobile-scrim mobile-only"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setOpen(false)}
            />
            <motion.aside
              className="admin-sidebar mobile-drawer mobile-only"
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ duration: 0.28, ease: [0.2, 1, 0.2, 1] }}
            >
              <div className="flex items-center justify-between mb-3">
                <div className="font-bold">Меню</div>
                <button
                  type="button"
                  className="btn btn-ghost text-xs"
                  onClick={() => setOpen(false)}
                >
                  ✕
                </button>
              </div>
              {nav}
            </motion.aside>
          </>
        ) : null}
      </AnimatePresence>

      <nav className="admin-bottom-nav mobile-only">
        {NAV.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={"end" in item ? item.end : false}
            className={({ isActive }) => (isActive ? "active" : undefined)}
          >
            <i className={`bi ${item.icon}`} aria-hidden />
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>

      <motion.main
        className="admin-main"
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.2, 1, 0.2, 1] }}
      >
        <Outlet />
      </motion.main>
    </div>
  );
}
