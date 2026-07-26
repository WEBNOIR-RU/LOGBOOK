import { cn } from '@/lib/utils'

interface SectionLabelProps {
  index: string
  label: string
  className?: string
}

export function SectionLabel({ index, label, className }: SectionLabelProps) {
  return (
    <div
      className={cn(
        'inline-flex items-center gap-2 px-3 py-1.5 rounded-pill border border-text-accent/20 bg-surface-accent/5 text-small font-medium text-text-accent mb-4',
        className,
      )}
    >
      <span className="tabular-nums opacity-70">{index}</span>
      <span className="w-px h-3 bg-text-accent/30" aria-hidden />
      <span className="uppercase tracking-wide">{label}</span>
    </div>
  )
}

interface SectionDividerProps {
  className?: string
}

export function SectionDivider({ className }: SectionDividerProps) {
  return (
    <div className={cn('relative py-6 md:py-8', className)} aria-hidden>
      <div className="h-px w-full bg-gradient-to-r from-transparent via-text-accent/25 to-transparent" />
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-text-accent/40" />
    </div>
  )
}
