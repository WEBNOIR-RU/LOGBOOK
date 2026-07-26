import { cn } from '@/lib/utils'
import type { HTMLAttributes, ReactNode } from 'react'

type BentoVariant = 'white' | 'accent' | 'dark'

interface BentoCardProps extends HTMLAttributes<HTMLDivElement> {
  variant?: BentoVariant
  children: ReactNode
  flat?: boolean
}

const variantStyles: Record<BentoVariant, string> = {
  white: 'bg-surface-white',
  accent: 'bg-surface-clay',
  dark: 'bg-surface-dark text-text-inverse',
}

export function BentoCard({
  variant = 'white',
  flat = false,
  className,
  children,
  ...props
}: BentoCardProps) {
  return (
    <div
      className={cn(
        'rounded-card p-6 md:p-8 flex flex-col gap-4 gsap-reveal',
        flat ? 'border border-black/6 bg-surface-white' : 'clay-card-section',
        variantStyles[variant],
        className,
      )}
      {...props}
    >
      {children}
    </div>
  )
}
