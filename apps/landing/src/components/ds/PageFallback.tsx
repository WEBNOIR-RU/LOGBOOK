export function PageFallback() {
  return (
    <div className="page-shell min-h-screen" aria-busy="true" aria-label="Загрузка страницы">
      <div className="container-ds py-5 sm:py-8">
        <div className="h-10 w-28 rounded-full bg-black/5 animate-pulse mb-8 md:mb-16" />
        <div className="space-y-4 max-w-lg">
          <div className="h-4 w-full rounded bg-black/5 animate-pulse" />
          <div className="h-4 w-4/5 rounded bg-black/5 animate-pulse" />
          <div className="h-12 w-48 rounded-full bg-black/5 animate-pulse mt-6" />
        </div>
      </div>
    </div>
  )
}
