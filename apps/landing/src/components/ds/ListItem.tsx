import { cn } from '@/lib/utils'

interface ListItemProps {
  index: number
  label: string
  className?: string
  isLast?: boolean
}

export function ListItem({ index, label, className, isLast = false }: ListItemProps) {
  const num = String(index).padStart(2, '0')
  return (
    <div
      className={cn(
        'flex justify-between gap-4 py-2.5 border-t border-black/5 text-small text-text-muted',
        isLast && 'border-b border-black/5',
        className,
      )}
    >
      <span className="shrink-0 tabular-nums">{num}/</span>
      <span className="text-text-primary font-medium text-right leading-snug">{label}</span>
    </div>
  )
}
