import { ArrowUpRight } from 'lucide-react'
import { forwardRef, type ButtonHTMLAttributes } from 'react'

import { cn } from '@/lib/utils'

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'dark' | 'light'
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(
  ({ className, variant = 'dark', children, ...props }, ref) => {
    return (
      <button
        ref={ref}
        type="button"
        className={cn(
          'w-9 h-9 rounded-full flex items-center justify-center border-none cursor-pointer gsap-press-btn',
          variant === 'dark'
            ? 'bg-surface-dark text-text-inverse shadow-clay-dark'
            : 'bg-surface-white text-text-primary shadow-clay-btn',
          className,
        )}
        {...props}
      >
        {children ?? <ArrowUpRight className="w-3.5 h-3.5" strokeWidth={2} />}
      </button>
    )
  },
)
IconButton.displayName = 'IconButton'
