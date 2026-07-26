import type { RefObject } from 'react'

import { buttonVariants } from '@/components/ui/button'
import { CardStack } from '@/components/ds/CardStack'
import { FloatingPill } from '@/components/ds/FloatingPill'
import { Heading, Text } from '@/components/ds/Typography'
import { LearnMoreLink } from '@/components/ds/InfoRow'
import { APP_URLS } from '@/lib/app-urls'
import { cn } from '@/lib/utils'

interface HeroSectionProps {
  sectionRef?: RefObject<HTMLElement | null>
  cardTopRef?: RefObject<HTMLDivElement | null>
  cardMiddleRef?: RefObject<HTMLDivElement | null>
  cardBottomRef?: RefObject<HTMLDivElement | null>
}

export function HeroSection({
  sectionRef,
  cardTopRef,
  cardMiddleRef,
  cardBottomRef,
}: HeroSectionProps) {
  return (
    <section
      ref={sectionRef}
      id="hero"
      className="relative py-8 md:py-16 pb-16 md:pb-28 flex flex-col items-center overflow-hidden"
      aria-labelledby="hero-heading"
    >
      <div className="pointer-events-none absolute inset-0 -z-10" aria-hidden>
        <div className="absolute top-1/4 -left-20 w-64 h-64 rounded-full bg-text-accent/8 blur-3xl" />
        <div className="absolute bottom-1/4 -right-16 w-48 h-48 rounded-full bg-surface-clay blur-2xl" />
      </div>

      <FloatingPill className="hidden sm:block top-[10%] left-0 -rotate-[5deg]">LOGBOOK AI</FloatingPill>
      <FloatingPill variant="alt" className="hidden md:block top-[20%] left-[2%] rotate-[3deg]">
        База знаний
      </FloatingPill>
      <FloatingPill className="top-[4%] right-0 sm:right-[5%] rotate-[5deg]">Протоколы</FloatingPill>
      <FloatingPill variant="alt" className="hidden sm:block top-[18%] right-[2%] -rotate-[2deg]">
        Созвоны
      </FloatingPill>

      <div className="title-wrapper gsap-hero relative w-full text-center flex flex-col justify-center items-center min-h-[220px] sm:min-h-[260px] md:min-h-[280px] gap-4 md:gap-6">
        <p
          className="z-[1] flex flex-col sm:flex-row gap-2 sm:gap-8 md:gap-[240px] text-[clamp(40px,12vw,120px)] font-light tracking-[-0.04em] text-text-primary leading-none"
          aria-hidden
        >
          <span>ЛОГ</span>
          <span>БУК</span>
        </p>

        <Heading
          as="h1"
          id="hero-heading"
          className="z-[1] max-w-3xl px-4 !text-[clamp(22px,4vw,36px)] !leading-[1.25] font-normal normal-case tracking-[-0.02em]"
        >
          База знаний, которая собирается сама из ваших встреч
        </Heading>

        <CardStack
          label="Отчёт"
          cardTopRef={cardTopRef}
          cardMiddleRef={cardMiddleRef}
          cardBottomRef={cardBottomRef}
          className="w-[160px] h-[200px] sm:w-[190px] sm:h-[240px] md:w-[220px] md:h-[280px]"
        />
      </div>

      <Text
        variant="lead"
        className="gsap-hero max-w-2xl px-4 text-center !text-small sm:!text-body text-text-muted"
      >
        Запись созвона → готовый протокол с решениями → умный архив с ИИ-поиском. Для менеджеров,
        тимлидов и команд.
      </Text>

      <div className="hero-bottom gsap-hero w-full flex flex-col items-start gap-8 mt-6 md:mt-10">
        <div className="max-w-md w-full">
          <LearnMoreLink href="#solution" />
          <Text variant="body" className="!text-small !text-text-muted mb-4">
            ЛОГБУК превращает записи встреч и голосовые в структурированную базу знаний: протоколы
            с решениями, задачи и контекст — с умным поиском по всей истории созвонов.
          </Text>
          <Text variant="accent" className="!text-small mb-6 block">
            10+ лет экспертизы в ML-разработках и системной интеграции.
          </Text>
          <a
            href={APP_URLS.register}
            className={cn(
              buttonVariants({ variant: 'primary' }),
              'w-full sm:w-auto no-underline gsap-press-btn',
            )}
          >
            → Запустить ЛОГБУК бесплатно
          </a>
        </div>
      </div>
    </section>
  )
}
