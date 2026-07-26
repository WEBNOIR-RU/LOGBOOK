import { useEffect, useState } from 'react'

import { BusinessRequestForm } from '@/components/ds/BusinessRequestForm'
import { PricingCard, type PricingPlan } from '@/components/ds/PricingCard'
import { SectionDivider, SectionLabel } from '@/components/ds/SectionDecor'
import { Heading, Text } from '@/components/ds/Typography'
import { LEGAL_CONTACT } from '@/content/legal/types'
import {
  FALLBACK_PLANS,
  fetchPublicPlans,
  toPricingPlan,
  type PublicPlan,
} from '@/lib/plans'

function splitPlans(plans: PublicPlan[]): {
  personal: PricingPlan[]
  business: PricingPlan
} {
  const businessRaw =
    plans.find((plan) => plan.slug === 'business') ??
    FALLBACK_PLANS.find((plan) => plan.slug === 'business')!
  const personal = plans
    .filter((plan) => plan.slug !== 'business')
    .slice(0, 3)
    .map(toPricingPlan)

  return {
    personal:
      personal.length > 0
        ? personal
        : FALLBACK_PLANS.filter((plan) => plan.slug !== 'business')
            .slice(0, 3)
            .map(toPricingPlan),
    business: toPricingPlan(businessRaw),
  }
}

export function PricingSection() {
  const initial = splitPlans(FALLBACK_PLANS)
  const [personal, setPersonal] = useState<PricingPlan[]>(initial.personal)
  const [business, setBusiness] = useState<PricingPlan>(initial.business)

  useEffect(() => {
    let cancelled = false
    void fetchPublicPlans().then((plans) => {
      if (cancelled) return
      const next = splitPlans(plans)
      setPersonal(next.personal)
      setBusiness(next.business)
    })
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <section id="pricing" aria-labelledby="pricing-heading" className="py-8 md:py-14 mb-6 md:mb-10">
      <SectionDivider />
      <SectionLabel index="05" label="Тарифы" />
      <Heading as="h2" id="pricing-heading" className="mb-3 normal-case">
        Тарифы для личного архива и командной базы знаний
      </Heading>

      <Text variant="body" className="mb-8 md:mb-10 max-w-2xl text-text-muted">
        Начните бесплатно — масштабируйтесь, когда архив встреч и протоколов станет больше. Все
        тарифы включают транскрибацию и ИИ-структурирование базы знаний.
      </Text>

      <div className="flex flex-col gap-5 md:gap-6 pt-4 md:pt-6">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 md:gap-6 items-stretch">
          {personal.map((plan, index) => (
            <PricingCard
              key={plan.id}
              plan={plan}
              index={index}
              compact
              className={index === 2 ? 'md:col-span-2 lg:col-span-1' : undefined}
            />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 md:gap-6 items-stretch max-w-5xl mx-auto w-full">
          <PricingCard plan={business} index={personal.length} compact />
          <BusinessRequestForm />
        </div>
      </div>

      <p className="mt-6 text-small text-text-muted text-center">
        Нужен другой объём? Напишите на{' '}
        <a href={`mailto:${LEGAL_CONTACT.email}`} className="text-text-accent underline underline-offset-2">
          {LEGAL_CONTACT.email}
        </a>
      </p>
    </section>
  )
}
