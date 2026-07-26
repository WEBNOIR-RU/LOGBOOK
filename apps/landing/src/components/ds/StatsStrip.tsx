import { cn } from '@/lib/utils'

const STATS = [
  { value: 'AI', label: 'чат по базе встреч' },
  { value: '10+', label: 'лет экспертизы в ML' },
  { value: '180', label: 'минут аудио бесплатно' },
  { value: '∞', label: 'форматов аудио и видео' },
]

export function StatsStrip({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        'grid grid-cols-2 lg:grid-cols-4 gap-px rounded-card overflow-hidden border border-black/6 bg-black/6 clay-card-section',
        className,
      )}
    >
      {STATS.map((stat) => (
        <div
          key={stat.label}
          className="bg-surface-white px-4 py-5 md:px-6 md:py-6 flex flex-col gap-1 text-center sm:text-left gsap-reveal"
        >
          <span className="text-[clamp(22px,4vw,32px)] font-bold text-text-accent leading-none">
            {stat.value}
          </span>
          <span className="text-small text-text-muted leading-snug">{stat.label}</span>
        </div>
      ))}
    </div>
  )
}
