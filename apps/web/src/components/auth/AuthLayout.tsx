import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Outlet, useLocation } from "react-router-dom";
import { AuthShell } from "./AuthShell";

const PANEL_EASE = [0.22, 1, 0.36, 1] as const;

/** Shared auth chrome: background stays put, panel slides on login ↔ register. */
export function AuthLayout() {
  const location = useLocation();
  const reduceMotion = useReducedMotion();

  return (
    <AuthShell withPanel={false}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={location.pathname}
          className="auth-panel w-full rounded-3xl bg-white px-7 py-9 shadow-[0_24px_80px_rgba(40,45,120,0.28)] sm:px-9 sm:py-10"
          initial={
            reduceMotion ? { opacity: 1, x: 0 } : { opacity: 0, x: -72 }
          }
          animate={{ opacity: 1, x: 0 }}
          exit={
            reduceMotion ? { opacity: 0 } : { opacity: 0, x: -72 }
          }
          transition={{
            duration: reduceMotion ? 0.01 : 0.38,
            ease: PANEL_EASE,
          }}
        >
          <Outlet />
        </motion.div>
      </AnimatePresence>
    </AuthShell>
  );
}
