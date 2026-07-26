import { User } from 'lucide-react'

import { buttonVariants } from '@/components/ui/button'
import { APP_URLS } from '@/lib/app-urls'
import { cn } from '@/lib/utils'

const NAV_ITEMS = [
  { label: 'Проблема', href: '#problem' },
  { label: 'Решение', href: '#solution' },
  { label: 'Сценарии', href: '#use-cases' },
  { label: 'Аудитория', href: '#audience' },
  { label: 'Тарифы', href: '#pricing' },
  { label: 'FAQ', href: '#faq' },
]

export function SiteHeader({ className }: { className?: string }) {
  return (
    <header
      className={cn(
        'flex justify-between items-center gap-4 mb-8 md:mb-16 relative z-[100] gsap-fade',
        className,
      )}
    >
      <a href="#" className="text-xl md:text-2xl font-medium tracking-tight no-underline">
        логбук
      </a>

      <a
        href={APP_URLS.login}
        className={cn(buttonVariants({ variant: 'secondary' }), 'lg:hidden !py-2 !px-4 no-underline')}
      >
        Войти
      </a>

      <nav className="hidden lg:flex gap-6 flex-1 justify-center" aria-label="Основная навигация">
        {NAV_ITEMS.map((item) => (
          <a
            key={item.href}
            href={item.href}
            className="text-nav text-text-muted font-medium no-underline hover:text-text-primary transition-colors"
          >
            {item.label}
          </a>
        ))}
      </nav>

      <div className="hidden lg:flex items-center">
        <a
          href={APP_URLS.login}
          className={cn(buttonVariants({ variant: 'secondary' }), 'gap-2 no-underline')}
        >
          <User className="w-3.5 h-3.5" />
          Войти
        </a>
      </div>
    </header>
  )
}
