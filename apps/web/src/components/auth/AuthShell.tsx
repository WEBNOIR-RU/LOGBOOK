import type { ReactNode } from "react";
import { AuthFloatField } from "./AuthFloatField";
import "./auth.css";

interface AuthShellProps {
  children: ReactNode;
  brandTitle?: string;
}

/** Full-viewport animated background with a left-aligned auth panel slot. */
export function AuthShell({
  children,
  brandTitle = "ЛОГБУК",
}: AuthShellProps) {
  return (
    <div className="relative h-dvh w-full overflow-hidden">
      <div className="auth-area" aria-hidden="true">
        <AuthFloatField />
      </div>

      <div className="relative z-10 flex h-full w-full items-stretch">
        <div className="flex w-full max-w-md flex-col justify-center overflow-y-auto px-4 py-8 sm:px-8 lg:pl-12 lg:pr-6">
          <div className="auth-panel my-auto w-full rounded-3xl bg-white px-7 py-9 shadow-[0_24px_80px_rgba(40,45,120,0.28)] sm:px-9 sm:py-10">
            {children}
          </div>
        </div>

        <div className="hidden flex-1 items-center justify-center px-10 lg:flex">
          <h1 className="auth-brand-mark text-5xl xl:text-6xl">{brandTitle}</h1>
        </div>
      </div>
    </div>
  );
}
