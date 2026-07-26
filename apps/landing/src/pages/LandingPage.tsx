import { lazy, Suspense, type RefObject } from 'react'

import { SiteFooter, FooterCTA } from '@/components/ds/SiteFooter'
import { SiteHeader } from '@/components/ds/SiteHeader'
import { CookieBanner } from '@/components/ds/CookieBanner'
import { StatsStrip } from '@/components/ds/StatsStrip'
import { useGsapAnimations } from '@/hooks/useGsapAnimations'
import { HeroSection } from '@/sections/HeroSection'

const BentoSection = lazy(() =>
  import('@/sections/BentoSection').then((module) => ({ default: module.BentoSection })),
)
const AudienceSection = lazy(() =>
  import('@/sections/AudienceSection').then((module) => ({ default: module.AudienceSection })),
)
const PricingSection = lazy(() =>
  import('@/sections/PricingSection').then((module) => ({ default: module.PricingSection })),
)
const FaqSection = lazy(() =>
  import('@/sections/FaqSection').then((module) => ({ default: module.FaqSection })),
)

function BelowFoldFallback() {
  return (
    <div aria-hidden className="space-y-8 md:space-y-12">
      <div className="h-64 rounded-card bg-black/[0.03] animate-pulse" />
      <div className="h-48 rounded-card bg-black/[0.03] animate-pulse" />
    </div>
  )
}

interface BelowFoldSectionsProps {
  bentoRef: RefObject<HTMLDivElement | null>
}

function BelowFoldSections({ bentoRef }: BelowFoldSectionsProps) {
  return (
    <Suspense fallback={<BelowFoldFallback />}>
      <BentoSection bentoRef={bentoRef} />
      <AudienceSection />
      <PricingSection />
      <FaqSection />
    </Suspense>
  )
}

export function LandingPage() {
  const { heroRef, cardTopRef, cardMiddleRef, cardBottomRef, bentoRef } = useGsapAnimations()

  return (
    <div className="page-shell min-h-screen">
      <div className="container-ds py-5 sm:py-8">
        <SiteHeader />
        <main>
          <HeroSection
            sectionRef={heroRef}
            cardTopRef={cardTopRef}
            cardMiddleRef={cardMiddleRef}
            cardBottomRef={cardBottomRef}
          />
          <StatsStrip className="mb-8 md:mb-12" />
          <BelowFoldSections bentoRef={bentoRef} />
        </main>
      </div>

      <FooterCTA />
      <SiteFooter />
      <CookieBanner />
    </div>
  )
}
