import type { LegalBlock } from '@/content/legal/types'
import { LegalText } from '@/components/legal/LegalText'

function LegalBlockView({ block }: { block: LegalBlock }) {
  switch (block.type) {
    case 'p':
      return (
        <p className="text-body text-text-body leading-relaxed">
          <LegalText text={block.text} />
        </p>
      )
    case 'ul':
      return (
        <ul className="list-disc pl-5 space-y-2 text-body text-text-body">
          {block.items.map((item) => (
            <li key={item} className="leading-relaxed">
              <LegalText text={item} />
            </li>
          ))}
        </ul>
      )
    case 'ol':
      return (
        <ol className="list-decimal pl-5 space-y-2 text-body text-text-body">
          {block.items.map((item) => (
            <li key={item} className="leading-relaxed">
              <LegalText text={item} />
            </li>
          ))}
        </ol>
      )
    case 'table':
      return (
        <div className="overflow-x-auto -mx-2 px-2">
          <table className="w-full min-w-[480px] text-small border-collapse">
            <thead>
              <tr className="border-b border-black/10">
                {block.headers.map((h) => (
                  <th
                    key={h}
                    className="text-left py-3 pr-4 font-semibold text-text-primary align-top"
                  >
                    <LegalText text={h} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row) => (
                <tr key={row.join('-')} className="border-b border-black/5">
                  {row.map((cell, i) => (
                    <td
                      key={`${cell}-${i}`}
                      className="py-3 pr-4 text-text-body align-top leading-relaxed"
                    >
                      <LegalText text={cell} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )
    default:
      return null
  }
}

export function LegalDocumentView({
  title,
  updatedAt,
  intro,
  sections,
  requisites,
}: {
  title: string
  updatedAt: string
  intro?: string
  sections: Array<{ id: string; title: string; blocks: LegalBlock[] }>
  requisites?: string[]
}) {
  return (
    <article className="legal-document max-w-3xl">
      <header className="mb-8 pb-6 border-b border-black/8">
        <h1 className="text-h1 mb-3">{title}</h1>
        <p className="text-small text-text-muted">Последнее обновление: {updatedAt}</p>
        {intro && (
          <p className="text-body text-text-lead mt-4 leading-relaxed">
            <LegalText text={intro} />
          </p>
        )}
      </header>

      <div className="space-y-10">
        {sections.map((section) => (
          <section key={section.id} id={section.id} className="scroll-mt-24">
            <h2 className="text-h2 mb-4">{section.title}</h2>
            <div className="space-y-4">
              {section.blocks.map((block, i) => (
                <LegalBlockView key={`${section.id}-${i}`} block={block} />
              ))}
            </div>
          </section>
        ))}
      </div>

      {requisites && requisites.length > 0 && (
        <footer className="mt-12 pt-6 border-t border-black/8">
          <p className="text-small font-semibold text-text-primary mb-3">Реквизиты Оператора</p>
          <ul className="space-y-1 text-small text-text-muted">
            {requisites.map((line) => (
              <li key={line}>
                <LegalText text={line} />
              </li>
            ))}
          </ul>
        </footer>
      )}
    </article>
  )
}
