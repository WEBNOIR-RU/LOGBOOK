import { ArrowUpRight, Briefcase, Calendar, GraduationCap, Heart, type LucideIcon } from 'lucide-react'

import { IconButton } from '@/components/ds/IconButton'
import { cn } from '@/lib/utils'

interface InfoRowProps {
  title: string
  description: string
  imageClass?: string
  icon?: LucideIcon
  className?: string
}

export function InfoRow({ title, description, imageClass, className }: InfoRowProps) {
  return (
    <div className={cn('flex gap-4 items-start', className)}>
      <div
        className={cn(
          'w-16 h-16 md:w-20 md:h-20 shrink-0 rounded-card-inner bg-cover bg-center',
          imageClass,
        )}
      />
      <div className="min-w-0">
        <h3 className="text-h3 font-semibold mb-1.5">{title}</h3>
        <p className="text-small text-text-muted leading-relaxed">{description}</p>
      </div>
    </div>
  )
}

export function UseCaseCard({ title, description, imageClass, icon: Icon }: InfoRowProps) {
  return (
    <article className="group relative flex min-h-[280px] md:min-h-[320px] overflow-hidden rounded-[28px] border border-black/6 bg-surface-white shadow-clay-light transition-[border-color,box-shadow] hover:border-text-accent/25 hover:shadow-[0_12px_40px_rgba(0,102,255,0.12)] gsap-reveal">
      <div
        className={cn(
          'absolute inset-0 bg-cover bg-center transition-transform duration-700 ease-out group-hover:scale-[1.04]',
          imageClass,
        )}
        aria-hidden
      />
      <div
        className="absolute inset-0 bg-gradient-to-b from-black/10 via-transparent to-black/25"
        aria-hidden
      />

      <div className="relative z-10 mt-auto p-4 md:p-5">
        <div className="rounded-[22px] md:rounded-[26px] border border-black/6 bg-surface-white/97 p-4 md:p-5 shadow-[0_10px_40px_rgba(0,0,0,0.14)] backdrop-blur-md">
          <div className="flex items-start gap-3.5">
            {Icon ? (
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface-clay text-text-accent">
                <Icon className="h-4 w-4" strokeWidth={1.75} />
              </div>
            ) : null}
            <div className="min-w-0 pt-0.5">
              <h3 className="text-h3 font-semibold mb-1.5 text-text-primary">{title}</h3>
              <p className="text-small leading-relaxed text-text-body">{description}</p>
            </div>
          </div>
        </div>
      </div>
    </article>
  )
}

export function ImageBlock({
  className,
  showAction = false,
  src,
  alt = '',
}: {
  className?: string
  showAction?: boolean
  src?: string
  alt?: string
}) {
  return (
    <div
      className={cn(
        'w-full rounded-[22px] md:rounded-[26px] border border-black/6 relative overflow-hidden shadow-[0_10px_40px_rgba(0,0,0,0.08)]',
        !src && 'bg-cover bg-center',
        className,
      )}
    >
      {src ? (
        <img src={src} alt={alt} className="block h-full w-full object-cover object-top" loading="lazy" />
      ) : null}
      {showAction ? (
        <IconButton className="absolute top-3 left-3 !w-8 !h-8 text-base">+</IconButton>
      ) : null}
    </div>
  )
}

export function QuoteHeader({ children }: { children?: React.ReactNode }) {
  return (
    <div className="flex justify-between items-start mb-6">
      <div className="text-4xl font-serif text-white/80 leading-none">"</div>
      <div className="flex items-center gap-2">{children}</div>
    </div>
  )
}

export function LearnMoreLink({ href = '#' }: { href?: string }) {
  return (
    <a
      href={href}
      className="inline-flex items-center gap-1.5 text-text-primary font-medium mb-2 no-underline text-small hover:text-text-accent transition-colors"
    >
      <ArrowUpRight className="w-3 h-3" strokeWidth={2} />
      Подробнее
    </a>
  )
}

export const USE_CASE_ICONS = {
  Бизнес: Briefcase,
  Личное: Heart,
  Учеба: GraduationCap,
  Мероприятия: Calendar,
} as const
