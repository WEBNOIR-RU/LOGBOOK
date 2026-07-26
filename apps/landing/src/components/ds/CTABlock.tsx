import { ArrowUpRight } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Heading, Text } from '@/components/ds/Typography'
import { cn } from '@/lib/utils'

interface CTABlockProps {
  title: string
  description: string
  buttonLabel: string
  href?: string
  onAction?: () => void
  className?: string
  inverted?: boolean
}

export function CTABlock({
  title,
  description,
  buttonLabel,
  href,
  onAction,
  className,
  inverted = false,
}: CTABlockProps) {
  const buttonVariant = inverted ? 'light' : 'primary'

  return (
    <div className={cn('flex flex-col items-center text-center gap-5 max-w-xl mx-auto', className)}>
      <Heading as="h2" uppercase className={inverted ? 'text-inverse' : undefined}>
        {title}
      </Heading>
      <Text variant="body" className={cn('max-w-2xl', inverted && 'text-inverse/90')}>
        {description}
      </Text>
      {href ? (
        <a
          href={href}
          className={cn(
            'inline-flex items-center justify-center gap-2 font-mono font-bold transition-all cursor-pointer border-none rounded-full text-nav gsap-press-btn no-underline',
            inverted
              ? 'bg-white text-surface-accent shadow-clay-btn px-6 py-3 hover:bg-white/95 hover:-translate-y-0.5 active:translate-y-0'
              : 'bg-surface-accent text-white shadow-[var(--shadow-btn-primary)] px-6 py-3 hover:bg-surface-accent-hover hover:shadow-[var(--shadow-btn-primary-hover)] hover:-translate-y-0.5 active:translate-y-0',
          )}
        >
          {buttonLabel}
          <ArrowUpRight className="w-3.5 h-3.5" strokeWidth={2} />
        </a>
      ) : (
        <Button variant={buttonVariant} showArrow onClick={onAction}>
          {buttonLabel}
        </Button>
      )}
    </div>
  )
}
