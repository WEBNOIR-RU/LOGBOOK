import { cva, type VariantProps } from 'class-variance-authority'
import { ArrowUpRight } from 'lucide-react'
import { forwardRef, type ButtonHTMLAttributes } from 'react'

import { cn } from '@/lib/utils'

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 font-mono font-bold transition-all cursor-pointer border-none disabled:opacity-50 disabled:pointer-events-none rounded-full text-nav',
  {
    variants: {
      variant: {
        primary:
          'bg-surface-accent text-white shadow-[var(--shadow-btn-primary)] px-6 py-3 hover:bg-surface-accent-hover hover:shadow-[var(--shadow-btn-primary-hover)] hover:-translate-y-0.5 active:translate-y-0',
        secondary:
          'bg-surface-clay text-text-primary shadow-clay-btn px-5 py-2.5 hover:bg-[#dfe1ef] hover:-translate-y-0.5 active:translate-y-0',
        light:
          'bg-white text-surface-accent shadow-clay-btn px-6 py-3 hover:bg-white/95 hover:-translate-y-0.5 active:translate-y-0',
        outline:
          'bg-transparent border border-black/20 text-text-primary px-4 py-2 text-small font-medium hover:bg-black/5',
        'outline-light':
          'bg-white/10 border border-white/35 text-white px-4 py-2 text-small font-medium hover:bg-white/20',
        'icon-round-dark':
          'w-9 h-9 rounded-full bg-surface-dark text-white shadow-clay-dark p-0',
      },
      size: {
        default: '',
        sm: 'px-4 py-2 text-small',
        lg: 'px-8 py-4 text-lead',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'default',
    },
  },
)

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  showArrow?: boolean
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, showArrow, children, ...props }, ref) => {
    return (
      <button
        ref={ref}
        className={cn(buttonVariants({ variant, size }), className, 'gsap-press-btn')}
        {...props}
      >
        {children}
        {showArrow && <ArrowUpRight className="w-3.5 h-3.5" strokeWidth={2} />}
      </button>
    )
  },
)
Button.displayName = 'Button'

export { buttonVariants }
