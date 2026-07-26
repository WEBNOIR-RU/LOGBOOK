import { cn } from '@/lib/utils'
import type { ElementType, HTMLAttributes, ReactNode } from 'react'

type HeadingLevel = 'h1' | 'h2' | 'h3'

interface HeadingProps extends HTMLAttributes<HTMLHeadingElement> {
  as?: HeadingLevel
  uppercase?: boolean
  children: ReactNode
}

export function Heading({
  as: Tag = 'h2',
  uppercase = false,
  className,
  children,
  ...props
}: HeadingProps) {
  const headingClass = {
    h1: 'text-h1',
    h2: 'text-h2',
    h3: 'text-h3',
  }[Tag]

  return (
    <Tag
      className={cn(headingClass, uppercase && Tag !== 'h1' && 'text-h2-upper', className)}
      {...props}
    >
      {children}
    </Tag>
  )
}

interface TextProps extends HTMLAttributes<HTMLElement> {
  as?: ElementType
  variant?: 'lead' | 'body' | 'accent' | 'caption' | 'small'
  children: ReactNode
}

export function Text({
  as: Tag = 'p',
  variant = 'body',
  className,
  children,
  ...props
}: TextProps) {
  const variantClass = {
    lead: 'text-lead',
    body: 'text-body',
    accent: 'text-accent',
    caption: 'text-caption',
    small: 'text-small',
  }[variant]

  return (
    <Tag className={cn(variantClass, className)} {...props}>
      {children}
    </Tag>
  )
}
