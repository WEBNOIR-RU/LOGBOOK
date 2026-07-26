import { AudienceCard } from '@/components/ds/AudienceCard'
import { SectionLabel } from '@/components/ds/SectionDecor'
import { Heading, Text } from '@/components/ds/Typography'

const AUDIENCE = [
  {
    title: 'Руководителям',
    description:
      'Контролируйте договоренности с партнерами и задачи команды, не переслушивая записи встреч. Всё видно на дашборде.',
  },
  {
    title: 'Менеджерам и аналитикам',
    description:
      'Экономьте часы на написании отчетов. Сотни звонков автоматически превращаются в единую структуру проекта.',
  },
  {
    title: 'Студентам и исследователям',
    description:
      'Получайте готовые конспекты для подготовки к экзаменам или диссертации за один клик. Больше никакой ручной расшифровки.',
  },
]

export function AudienceSection() {
  return (
    <section
      id="audience"
      aria-labelledby="audience-heading"
      className="relative py-10 md:py-16 px-5 sm:px-8 md:px-10 bg-surface-dark text-text-inverse rounded-card my-8 md:my-14 overflow-hidden"
    >
      <div className="pointer-events-none absolute -top-20 -right-20 w-56 h-56 rounded-full bg-text-accent/15 blur-3xl" aria-hidden />
      <div className="pointer-events-none absolute -bottom-16 -left-16 w-40 h-40 rounded-full bg-white/5 blur-2xl" aria-hidden />

      <div className="relative">
        <SectionLabel index="04" label="Аудитория" className="!border-white/20 !bg-white/5 !text-white/90" />
      <Heading as="h2" id="audience-heading" className="!text-text-inverse mb-3 normal-case">
        Для кого база знаний встреч и протоколов
      </Heading>
      <Text variant="lead" className="!text-white/75 mb-8 md:mb-10 max-w-2xl">
        ЛОГБУК создан для тех, кто ежедневно работает с большими потоками информации из созвонов.
      </Text>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 md:gap-6">
          {AUDIENCE.map((item, i) => (
            <AudienceCard
              key={item.title}
              title={item.title}
              description={item.description}
              index={i + 1}
            />
          ))}
        </div>
      </div>
    </section>
  )
}
