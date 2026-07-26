import { BentoCard } from '@/components/ds/BentoCard'
import { Heading, Text } from '@/components/ds/Typography'
import { cn } from '@/lib/utils'

interface AudienceCardProps {
  title: string
  description: string
  index?: number
  className?: string
}

export function AudienceCard({ title, description, index, className }: AudienceCardProps) {
  return (
    <BentoCard variant="white" flat className={cn('h-full relative', className)}>
      {index !== undefined && (
        <span className="absolute top-4 right-4 text-small text-text-muted/40 font-bold tabular-nums">
          0{index}
        </span>
      )}
      <Heading as="h3" className="!text-h3 !font-semibold pr-8">
        {title}
      </Heading>
      <Text variant="body">{description}</Text>
    </BentoCard>
  )
}
