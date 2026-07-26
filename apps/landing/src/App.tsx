import { lazy, Suspense } from 'react'

import { PageFallback } from '@/components/ds/PageFallback'
import { usePageSeo } from '@/hooks/usePageSeo'
import { isLegalPath } from '@/lib/legal-routes'
import { useRouter } from '@/lib/router'

const LandingPage = lazy(() =>
  import('@/pages/LandingPage').then((module) => ({ default: module.LandingPage })),
)
const LegalPage = lazy(() =>
  import('@/pages/LegalPage').then((module) => ({ default: module.LegalPage })),
)

export default function App() {
  const { path } = useRouter()
  usePageSeo(path)

  if (isLegalPath(path)) {
    return (
      <Suspense fallback={<PageFallback />}>
        <LegalPage />
      </Suspense>
    )
  }

  return (
    <Suspense fallback={<PageFallback />}>
      <LandingPage />
    </Suspense>
  )
}
