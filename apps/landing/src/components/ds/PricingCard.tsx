import { Building2, Check, Gift, Sparkles, Zap, type LucideIcon } from 'lucide-react'

import { Button, buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export interface PricingPlan {
  id: string
  name: string
  price: string
  period?: string
  description: string
  features: string[]
  cta: string
  href?: string
  highlighted?: boolean
  badge?: string
}

interface PricingCardProps {
  plan: PricingPlan
  index: number
  className?: string
  compact?: boolean
}

const PLAN_ICONS: Record<PricingPlan['id'], LucideIcon> = {
  free: Gift,
  start: Zap,
  profi: Sparkles,
  business: Building2,
}

export function PricingCard({ plan, index, className, compact = false }: PricingCardProps) {
  const Icon = PLAN_ICONS[plan.id] ?? Gift
  const isClickable = Boolean(plan.href)

  return (
    <article
      className={cn(
        'pricing-card gsap-pricing-card relative flex flex-col h-full rounded-card bg-surface-white',
        compact ? 'p-5 md:p-6' : 'p-6 md:p-8',
        plan.highlighted && 'pricing-card--highlighted xl:-translate-y-2 z-[1]',
        isClickable && 'pricing-card--clickable',
        className,
      )}
    >
      {plan.highlighted && <div className="pricing-card-glow" aria-hidden />}

      {plan.badge && <span className="pricing-badge">{plan.badge}</span>}

      <div className="pricing-card-accent-bar" aria-hidden />

      <div className="relative z-[1] flex flex-col h-full overflow-hidden rounded-[calc(var(--radius-card)-2px)]">
        <div className={cn('flex items-start justify-between gap-3', compact ? 'mb-4' : 'mb-5')}>
          <div className="pricing-card-icon" aria-hidden>
            <Icon className="w-5 h-5" strokeWidth={2.25} />
          </div>
          <span className="pricing-card-index">0{index + 1}</span>
        </div>

        <div className={cn(compact ? 'mb-4' : 'mb-5')}>
          <h3 className="text-h3 font-semibold mb-1.5">{plan.name}</h3>
          <p className="text-small text-text-muted leading-relaxed">{plan.description}</p>
        </div>

        <div className="pricing-price-panel">
          <p className="flex items-baseline gap-1.5 flex-wrap">
            <span className="text-[clamp(30px,4.5vw,40px)] font-bold tracking-tight leading-none text-text-primary">
              {plan.price}
            </span>
            {plan.period && <span className="text-small text-text-muted">{plan.period}</span>}
          </p>
        </div>

        <ul className={cn('flex flex-col flex-1', compact ? 'gap-2 mb-5' : 'gap-3 mb-8')}>
          {plan.features.map((feature) => (
            <li key={feature} className="pricing-feature flex gap-2.5 text-small text-text-body leading-relaxed">
              <span className="pricing-feature-check" aria-hidden>
                <Check className="w-3 h-3" strokeWidth={3} />
              </span>
              {feature}
            </li>
          ))}
        </ul>

        {plan.href ? (
          <a
            href={plan.href}
            className={cn(
              buttonVariants({ variant: plan.highlighted ? 'primary' : 'secondary' }),
              'pricing-card-link w-full justify-center no-underline gsap-press-btn mt-auto',
            )}
            aria-label={`${plan.cta}: ${plan.name}`}
          >
            {plan.cta}
          </a>
        ) : (
          <Button
            variant={plan.highlighted ? 'primary' : 'secondary'}
            className="w-full justify-center mt-auto"
          >
            {plan.cta}
          </Button>
        )}
      </div>
    </article>
  )
}
