import { FAQ_ITEMS } from '@/content/faq'
import { SectionDivider, SectionLabel } from '@/components/ds/SectionDecor'
import { Heading, Text } from '@/components/ds/Typography'

export function FaqSection() {
  return (
    <section id="faq" aria-labelledby="faq-heading" className="py-8 md:py-14 mb-6 md:mb-10">
      <SectionDivider />
      <SectionLabel index="06" label="FAQ" />
      <Heading as="h2" id="faq-heading" uppercase className="mb-3">
        ЧАСТО ЗАДАВАЕМЫЕ ВОПРОСЫ
      </Heading>
      <Text variant="body" className="mb-8 md:mb-10 max-w-2xl text-text-muted">
        Ответы о базе знаний встреч, архиве протоколов и LOGBOOK AI.
      </Text>

      <dl className="grid grid-cols-1 md:grid-cols-2 gap-5 md:gap-6">
        {FAQ_ITEMS.map((item) => (
          <div
            key={item.question}
            className="clay-card-section bg-surface-white p-5 md:p-6 gsap-reveal"
          >
            <dt className="text-h3 font-semibold mb-2">{item.question}</dt>
            <dd className="text-small text-text-body leading-relaxed m-0">{item.answer}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
