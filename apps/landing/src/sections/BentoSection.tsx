import { ArrowUpRight } from 'lucide-react'

import { buttonVariants } from '@/components/ui/button'
import { BentoCard } from '@/components/ds/BentoCard'
import { ImageBlock, USE_CASE_ICONS, UseCaseCard } from '@/components/ds/InfoRow'
import { SectionDivider, SectionLabel } from '@/components/ds/SectionDecor'
import { Heading, Text } from '@/components/ds/Typography'
import { APP_URLS } from '@/lib/app-urls'
import { MEDIA } from '@/lib/media'
import { cn } from '@/lib/utils'

const PROBLEMS = [
  'Заметки остаются в чатах',
  'Записи «на потом» никто не переслушивает',
  'Контекст решений теряется со временем',
] as const

const STEPS = [
  {
    title: '1. Загрузка в один клик',
    note: 'веб или Telegram-бот',
  },
  {
    title: '2. ИИ-протокол вместо часов расшифровок',
    note: 'контекст, решения, задачи, риски',
  },
  {
    title: '3. Единый структурированный архив',
    note: 'папки, роли, доступ компании',
  },
  {
    title: '4. LOGBOOK AI',
    note: 'задавайте вопросы всей базе знаний сразу',
  },
] as const

const USE_CASES = [
  {
    title: 'Бизнес' as const,
    description: 'Протоколы совещаний, планерки, интервью. Забудьте о ручных follow-up письмах.',
    imageClass: "bg-[url('/media/images/business-people.jpg')]",
  },
  {
    title: 'Личное' as const,
    description:
      'Сессии с психологом, голосовые дневники, идеи для хобби — всё сохранено и систематизировано.',
    imageClass: "bg-[url('/media/images/20943650.jpg')]",
  },
  {
    title: 'Учеба' as const,
    description: 'Лекции, вебинары, курсы. Конспект за один клик без потери смысла.',
    imageClass: "bg-[url('/media/images/book-laptop.jpg')]",
  },
  {
    title: 'Мероприятия' as const,
    description: 'Организация встреч с подрядчиками и структурирование мозговых штурмов.',
    imageClass: "bg-[url('/media/images/group-people.jpg')]",
  },
]

interface BentoSectionProps {
  bentoRef?: React.RefObject<HTMLDivElement | null>
}

export function BentoSection({ bentoRef }: BentoSectionProps) {
  return (
    <div ref={bentoRef} className="flex flex-col gap-8 md:gap-14 mb-10 md:mb-16">
      <SectionDivider />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 md:gap-8 lg:gap-10 items-stretch">
        <BentoCard variant="white" id="problem" aria-labelledby="problem-heading">
          <SectionLabel index="01" label="Проблема" />
          <Heading as="h2" id="problem-heading" className="mb-2 normal-case">
            Почему обычные базы знаний не работают для созвонов
          </Heading>
          <Text variant="body" className="mb-5 text-text-muted">
            Встречи — главный источник решений, но знания из созвонов редко попадают в систему.
          </Text>
          <ImageBlock
            src={MEDIA.images.appDashboard}
            alt="Рабочая область Логбука: папки встреч и протоколы"
            className="aspect-[967/336]"
          />
          <ul className="mt-4 space-y-4">
            {PROBLEMS.map((title) => (
              <li key={title}>
                <Heading as="h3" className="mb-0">
                  {title}
                </Heading>
              </li>
            ))}
          </ul>
        </BentoCard>

        <BentoCard variant="accent" id="solution" aria-labelledby="solution-heading">
          <SectionLabel index="02" label="Решение" />
          <div className="flex justify-between items-start gap-4 mb-2">
            <span className="text-4xl font-serif text-white/80 leading-none select-none">"</span>
            <div className="flex items-center gap-2 shrink-0">
              <a
                href={APP_URLS.workspace}
                className={cn(
                  buttonVariants({ variant: 'outline-light' }),
                  '!text-xs !py-1.5 !px-3 no-underline',
                )}
              >
                Проверить
              </a>
              <a
                href={APP_URLS.workspace}
                aria-label="Открыть приложение ЛОГБУК"
                className={cn(
                  'inline-flex w-8 h-8 items-center justify-center rounded-full border-none',
                  'bg-surface-dark text-text-inverse shadow-clay-dark no-underline gsap-press-btn',
                )}
              >
                <ArrowUpRight className="w-3.5 h-3.5" strokeWidth={2} />
              </a>
            </div>
          </div>
          <Heading as="h2" id="solution-heading" className="mb-3 normal-case">
            Как ЛОГБУК строит базу знаний за вас
          </Heading>
          <Text variant="body" className="mb-5">
            От записи созвона до структурированного архива с ИИ-поиском — без ручной работы. Логбук
            связывает встречи, лекции и задачи в интеллект-карты: вы видите не просто список
            файлов, а живую структуру вашей деятельности.
          </Text>
          <ol className="space-y-4 list-none m-0 p-0">
            {STEPS.map((step) => (
              <li key={step.title}>
                <Heading as="h3" className="mb-1">
                  {step.title}
                </Heading>
                <Text variant="body" className="!text-small text-text-muted">
                  {step.note}
                </Text>
              </li>
            ))}
          </ol>
        </BentoCard>
      </div>

      <SectionDivider />

      <section id="use-cases" aria-labelledby="use-cases-heading" className="flex flex-col gap-6">
        <SectionLabel index="03" label="Сценарии" />
        <div className="max-w-2xl">
          <Heading as="h2" id="use-cases-heading" className="mb-2 normal-case">
            База знаний для любого сценария работы с созвонами
          </Heading>
          <Text variant="body" className="text-text-muted">
            ЛОГБУК адаптируется под бизнес, учёбу, личные записи и мероприятия.
          </Text>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 md:gap-8">
          {USE_CASES.map((item) => (
            <UseCaseCard
              key={item.title}
              {...item}
              icon={USE_CASE_ICONS[item.title]}
            />
          ))}
        </div>
      </section>
    </div>
  )
}
