import { ArrowLeft } from 'lucide-react'

import { LegalDocumentView } from '@/components/legal/LegalDocumentView'
import { CookieBanner } from '@/components/ds/CookieBanner'
import { getLegalDocument, LEGAL_PAGES } from '@/content/legal/index'
import { AppLink, useRouter } from '@/lib/router'

export function LegalPage() {
  const { path } = useRouter()
  const document = getLegalDocument(path)

  if (!document) {
    return (
      <div className="page-shell min-h-screen">
        <div className="container-ds py-16 text-center">
          <h1 className="text-h1 mb-4">Документ не найден</h1>
          <AppLink to="/" className="text-accent text-small no-underline hover:underline">
            Вернуться на главную
          </AppLink>
        </div>
      </div>
    )
  }

  return (
    <div className="page-shell min-h-screen pb-24">
      <div className="border-b border-black/6 bg-surface-white/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="container-ds py-4 flex items-center justify-between gap-4">
          <AppLink
            to="/"
            className="inline-flex items-center gap-2 text-small text-text-muted no-underline hover:text-text-primary transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            На главную
          </AppLink>
          <AppLink to="/" className="text-lg font-medium tracking-tight no-underline">
            логбук
          </AppLink>
        </div>
      </div>

      <div className="container-ds py-8 md:py-12">
        <div className="grid grid-cols-1 lg:grid-cols-[220px_1fr] gap-8 lg:gap-12">
          <aside className="lg:sticky lg:top-24 lg:self-start">
            <p className="text-small font-semibold uppercase tracking-wide text-text-muted mb-3">
              Документы
            </p>
            <nav className="flex flex-row lg:flex-col gap-2 lg:gap-1 overflow-x-auto pb-2 lg:pb-0">
              {LEGAL_PAGES.map((page) => (
                <AppLink
                  key={page.path}
                  to={page.path}
                  className={`text-small no-underline whitespace-nowrap px-3 py-2 rounded-button transition-colors ${
                    path === page.path
                      ? 'bg-surface-clay text-text-primary font-medium'
                      : 'text-text-muted hover:text-text-primary hover:bg-surface-light'
                  }`}
                >
                  {page.path === '/privacy' && 'Конфиденциальность'}
                  {page.path === '/terms' && 'Соглашение'}
                  {page.path === '/personal-data' && 'Перс. данные'}
                  {page.path === '/cookies' && 'Cookie'}
                </AppLink>
              ))}
            </nav>
          </aside>

          <div className="clay-card-section bg-surface-white p-6 md:p-10 min-w-0">
            <LegalDocumentView {...document} />
          </div>
        </div>
      </div>

      <CookieBanner />
    </div>
  )
}
