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
    <div className="relative h-dvh w-full overflow-hidden">
      <div className="auth-area" aria-hidden="true">
        <AuthFloatField />
      </div>

      <div className="relative z-10 flex h-full w-full items-stretch">
        <div className="flex w-full max-w-lg flex-col justify-center overflow-y-auto lg:pl-8 lg:pr-4">
          {/* Padding lives inside the scrollport so box-shadow is not clipped
              (overflow-y:auto also forces overflow-x clipping). */}
          <div className="auth-panel-slot my-auto w-full px-8 py-12 sm:px-10 sm:py-14">
            {withPanel ? (
              <div className="auth-panel w-full rounded-3xl bg-white px-7 py-9 shadow-[0_24px_80px_rgba(40,45,120,0.28)] sm:px-9 sm:py-10">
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
