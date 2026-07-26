import type { CSSProperties, RefObject } from 'react'

import { cn } from '@/lib/utils'

interface StackCardData {
  title: string
  day?: number
}

interface CardStackProps {
  label?: string
  cards?: [StackCardData, StackCardData, StackCardData]
  className?: string
  cardTopRef?: RefObject<HTMLDivElement | null>
  cardMiddleRef?: RefObject<HTMLDivElement | null>
  cardBottomRef?: RefObject<HTMLDivElement | null>
}

const DEFAULT_CARDS: [StackCardData, StackCardData, StackCardData] = [
  { title: 'Черновик макета' },
  { title: 'Интеграция ИИ' },
  { title: 'Отчёт' },
]

const SKELETON_COUNT = 6

interface StackNoteCardProps extends StackCardData {
  className?: string
  style?: CSSProperties
  cardRef?: RefObject<HTMLDivElement | null>
}

function StackNoteCard({ title, day, className, style, cardRef }: StackNoteCardProps) {
  const today = new Date()
  const dayValue = day ?? today.getDate()
  const dayLabel = String(dayValue).padStart(2, '0')
  const dateLabel = today.toLocaleDateString('ru-RU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })

  return (
    <div
      ref={cardRef}
      className={cn(
        'stack-card absolute inset-0 origin-center will-change-transform',
        className,
      )}
      style={style}
    >
      <div className="relative flex h-full flex-col overflow-hidden rounded-[28px] border border-black/6 bg-gradient-to-br from-white via-white to-[#ece8f4] p-4 shadow-[0_8px_28px_rgba(0,0,0,0.08)] md:rounded-[32px] md:p-5">
        <p className="text-left text-sm font-normal text-text-primary md:text-[15px]">{title}</p>

        <div className="mt-4 flex flex-1 flex-col gap-2 md:mt-5 md:gap-2.5" aria-hidden>
          {Array.from({ length: SKELETON_COUNT }, (_, index) => (
            <span key={index} className="block h-2 rounded-full bg-text-accent/15 md:h-2.5" />
          ))}
        </div>

        <time
          dateTime={today.toISOString().slice(0, 10)}
          className="pointer-events-none absolute right-4 bottom-3 text-[52px] leading-none font-normal text-[#cfc8dc]/75 select-none md:right-5 md:bottom-4 md:text-[68px]"
        >
          {dayLabel}
          <span className="sr-only">{dateLabel}</span>
        </time>
      </div>
    </div>
  )
}

export function CardStack({
  label = 'Отчёт',
  cards = DEFAULT_CARDS,
  className,
  cardTopRef,
  cardMiddleRef,
  cardBottomRef,
}: CardStackProps) {
  const [bottomCard, middleCard, topCard] = cards
  const resolvedTop: StackCardData = { ...topCard, title: label || topCard.title }

  return (
    <div
      className={cn(
        'absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-10',
        className,
      )}
    >
      <StackNoteCard
        {...bottomCard}
        cardRef={cardBottomRef}
        style={{ transform: 'rotate(-15deg) translate(-20px, 10px) scale(0.9)' }}
      />
      <StackNoteCard
        {...middleCard}
        cardRef={cardMiddleRef}
        style={{ transform: 'rotate(-5deg) translate(-10px, 5px) scale(0.95)' }}
      />
      <StackNoteCard
        {...resolvedTop}
        cardRef={cardTopRef}
        style={{ transform: 'rotate(8deg)' }}
      />
    </div>
  )
}
