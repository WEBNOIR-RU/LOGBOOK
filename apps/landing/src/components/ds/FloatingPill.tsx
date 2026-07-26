import { cn } from '@/lib/utils'
import type { HTMLAttributes } from 'react'

interface FloatingPillProps extends HTMLAttributes<HTMLDivElement> {
  variant?: 'default' | 'alt'
}

export function FloatingPill({
  className,
  variant = 'default',
  children,
  ...props
}: FloatingPillProps) {
  return (
    <div
      className={cn(
        'absolute border border-black/10 rounded-pill px-4 py-2 text-small text-text-muted backdrop-blur-sm',
        variant === 'default' ? 'float-anim' : 'float-anim-alt',
        className,
      )}
      {...props}
    >
      {children}
    </div>
  )
}
