import type { ReactNode } from "react";
import { AuthFloatField } from "./AuthFloatField";
import "./auth.css";

interface AuthShellProps {
  children: ReactNode;
  brandTitle?: string;
  /**
   * When false, the caller renders the white card (used for animated login/register).
   * Defaults to true for legal pages and other static auth screens.
   */
  withPanel?: boolean;
}

/** Full-viewport animated background with a left-aligned auth panel slot. */
export function AuthShell({
  children,
  brandTitle = "ЛОГБУК",
  withPanel = true,
}: AuthShellProps) {
  return (
    <div className="relative h-[var(--app-height)] w-full overflow-x-hidden overflow-y-auto overscroll-y-contain">
      <div className="auth-area" aria-hidden="true">
        <AuthFloatField />
      </div>

      <div className="relative z-10 flex min-h-full w-full items-stretch">
        <div className="flex w-full max-w-lg flex-col justify-center lg:pl-8 lg:pr-4">
          <div className="auth-panel-slot my-auto w-full px-4 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom,0px),var(--keyboard-inset,0px))] sm:px-6 sm:py-8">
            {withPanel ? (
              <div className="auth-panel w-full rounded-3xl bg-white px-4 py-6 shadow-[0_24px_80px_rgba(40,45,120,0.28)] sm:px-6 sm:py-7">
                {children}
              </div>
            ) : (
              children
            )}
          </div>
        </div>

        <div className="hidden min-w-0 flex-1 items-center justify-center px-10 lg:flex">
          <h1 className="auth-brand-mark text-5xl xl:text-6xl">{brandTitle}</h1>
        </div>
      </div>
    </div>
  );
}
