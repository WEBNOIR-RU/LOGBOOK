import { Skeleton } from "../ui/Skeleton";

interface AppShellSkeletonProps {
  errorMessage?: string | null;
  onRetry?: () => void;
}

function WorkspaceGridSkeleton() {
  return (
    <div className="relative flex h-full min-h-0 w-full flex-col overflow-hidden border-r border-blue-50 pt-[5px] pr-[5px] pb-4 pl-4">
      <div className="mb-4 flex items-center justify-between gap-3">
        <Skeleton className="h-8 w-40" />
        <div className="flex gap-2">
          <Skeleton className="h-8 w-24 rounded-full" />
          <Skeleton className="h-8 w-8 rounded-full" />
        </div>
      </div>
      <div className="workspace-card-grid workspace-card-grid--airy grid grid-cols-[repeat(auto-fill,minmax(116px,140px))] content-start gap-3 min-[1920px]:grid-cols-[repeat(auto-fill,minmax(140px,168px))] min-[1920px]:gap-4">
        {Array.from({ length: 8 }, (_, index) => (
          <Skeleton
            key={index}
            className="aspect-square w-full rounded-xl"
          />
        ))}
      </div>
    </div>
  );
}

function RightPanelSkeleton() {
  return (
    <aside className="hidden h-full min-h-0 w-[28%] shrink-0 flex-col gap-3 overflow-hidden p-3 min-[1800px]:w-[32%] lg:flex">
      <div className="rounded-lg border border-blue-100/70 bg-white/80 p-4 shadow-sm">
        <Skeleton className="mb-3 h-3 w-24" />
        <Skeleton className="mb-2 h-28 w-full rounded-lg" />
        <div className="grid grid-cols-7 gap-1">
          {Array.from({ length: 7 }, (_, index) => (
            <Skeleton key={index} className="h-6 w-full" />
          ))}
        </div>
      </div>
      <div className="rounded-lg border border-blue-100/70 bg-white/80 p-4 shadow-sm">
        <Skeleton className="mb-3 h-3 w-20" />
        <Skeleton className="h-16 w-full rounded-lg" />
      </div>
      <div className="rounded-lg border border-blue-100/70 bg-white/80 p-4 shadow-sm">
        <Skeleton className="mb-3 h-3 w-16" />
        <Skeleton className="h-10 w-full rounded-lg" />
        <Skeleton className="mt-2 h-10 w-full rounded-lg" />
      </div>
    </aside>
  );
}

export function AppShellSkeleton({
  errorMessage,
  onRetry,
}: AppShellSkeletonProps) {
  return (
    <>
      <div className="mesh-gradient" aria-hidden="true" />
      <div className="app-shell relative z-10 flex w-screen overflow-hidden">
        <aside className="hidden h-full w-[56px] shrink-0 flex-col border-r border-transparent bg-gemini-bg px-2 py-4 min-[1920px]:w-[64px] md:flex">
          <Skeleton className="mx-auto mb-6 h-8 w-8 rounded-[9px]" />
          <div className="flex flex-1 flex-col gap-2">
            {Array.from({ length: 4 }, (_, index) => (
              <Skeleton key={index} className="mx-auto h-8 w-8 rounded-full" />
            ))}
          </div>
          <div className="mt-auto flex flex-col gap-2 pt-4">
            <Skeleton className="mx-auto h-8 w-8 rounded-full" />
            <Skeleton className="mx-auto h-8 w-8 rounded-full" />
          </div>
        </aside>

        <main className="relative flex h-full min-w-0 flex-1 flex-col overflow-hidden bg-transparent pb-[calc(3.5rem+env(safe-area-inset-bottom))] md:pb-0">
          <header className="safe-top flex h-12 shrink-0 items-center justify-between border-b border-border-muted/60 px-4 lg:h-14">
            <div className="flex min-w-0 items-center gap-2">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-4 w-4 rounded-full" />
              <Skeleton className="h-4 w-32" />
            </div>
            <div className="flex items-center gap-2">
              <Skeleton className="h-8 w-8 rounded-full" />
              <Skeleton className="h-8 w-28 rounded-full" />
            </div>
          </header>

          <div className="relative flex min-h-0 flex-1 overflow-hidden">
            <div className="relative h-full min-h-0 w-full min-w-0 overflow-hidden lg:w-[72%] lg:shrink-0 min-[1800px]:lg:w-[68%]">
              <WorkspaceGridSkeleton />
              {errorMessage && (
                <div className="absolute inset-0 flex items-center justify-center bg-white/55 p-6 backdrop-blur-[1px]">
                  <div className="max-w-sm rounded-2xl border border-border-muted bg-white px-6 py-5 text-center shadow-sm">
                    <p className="text-[13px] font-bold text-on-surface">
                      Не удалось загрузить данные
                    </p>
                    <p className="mt-2 text-[12px] leading-relaxed text-on-surface-variant opacity-70">
                      {errorMessage}
                    </p>
                    {onRetry && (
                      <button
                        type="button"
                        onClick={onRetry}
                        className="mt-4 rounded-full bg-primary px-5 py-2.5 text-[12px] font-bold text-on-primary transition-opacity hover:opacity-90"
                      >
                        Повторить
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
            <RightPanelSkeleton />
          </div>
        </main>
      </div>

      <nav
        aria-hidden="true"
        className="fixed inset-x-0 bottom-0 z-50 flex border-t border-border-muted bg-white/40 backdrop-blur-xl md:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        {Array.from({ length: 5 }, (_, index) => (
          <div key={index} className="flex flex-1 items-center justify-center py-2">
            <Skeleton className="h-8 w-8 rounded-full" />
          </div>
        ))}
      </nav>
    </>
  );
}
