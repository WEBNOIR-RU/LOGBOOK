import type { Config } from 'tailwindcss'

/** Tailwind v4 theme extension — primary tokens live in src/styles/tokens.css @theme */
const config: Config = {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Cousine', 'monospace'],
        mono: ['Cousine', 'monospace'],
      },
      colors: {
        'text-primary': 'var(--text-primary)',
        'text-lead': 'var(--text-lead)',
        'text-body': 'var(--text-body)',
        'text-accent': 'var(--text-accent)',
        'text-muted': 'var(--text-muted)',
        'text-inverse': 'var(--text-inverse)',
        'surface-light': 'var(--surface-light)',
        'surface-white': 'var(--surface-white)',
        'surface-accent': 'var(--surface-accent)',
        'surface-accent-hover': 'var(--surface-accent-hover)',
        'surface-dark': 'var(--surface-dark)',
        'surface-clay': 'var(--surface-clay)',
      },
      maxWidth: {
        container: 'var(--container-max)',
      },
      borderRadius: {
        pill: 'var(--radius-pill)',
        button: 'var(--radius-button)',
        card: 'var(--radius-card)',
        'card-inner': 'var(--radius-card-inner)',
      },
      boxShadow: {
        'clay-light': 'var(--shadow-clay-light)',
        'clay-deep': 'var(--shadow-clay-deep)',
        'clay-btn': 'var(--shadow-clay-btn)',
        'clay-dark': 'var(--shadow-clay-dark)',
      },
    },
  },
}

export default config
