import type { ReactNode } from 'react'

const PLACEHOLDER_RE = /\[\[(.+?)]]/g

function splitPlaceholders(text: string): ReactNode[] {
  const parts: ReactNode[] = []
  let lastIndex = 0
  let match: RegExpExecArray | null

  PLACEHOLDER_RE.lastIndex = 0
  while ((match = PLACEHOLDER_RE.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index))
    }
    parts.push(
      <span key={`${match.index}-${match[1]}`} className="text-red-600 font-medium">
        {match[1]}
      </span>,
    )
    lastIndex = match.index + match[0].length
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex))
  }

  return parts.length > 0 ? parts : [text]
}

export function LegalText({
  text,
  className,
}: {
  text: string
  className?: string
}) {
  return <span className={className}>{splitPlaceholders(text)}</span>
}

export function hasPlaceholder(text: string): boolean {
  return PLACEHOLDER_RE.test(text)
}
