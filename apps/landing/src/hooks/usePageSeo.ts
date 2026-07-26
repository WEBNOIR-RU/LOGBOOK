import { useEffect } from 'react'

import { applyPageSeo, getSeoForPath } from '@/lib/seo'

export function usePageSeo(path: string) {
  useEffect(() => {
    applyPageSeo(getSeoForPath(path))
  }, [path])
}
