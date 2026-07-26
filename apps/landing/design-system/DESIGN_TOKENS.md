# Logbook Design System — Token Sync (Code ↔ Figma)

Source of truth: [`src/styles/tokens.css`](../src/styles/tokens.css)

## Color Variables

| CSS Variable | Figma Variable (Primitives) | HEX | Scope |
|---|---|---|---|
| `--text-primary` | `color/text/primary` | `#111111` | TEXT_FILL |
| `--text-lead` | `color/text/lead` | `#333333` | TEXT_FILL |
| `--text-body` | `color/text/body` | `#555555` | TEXT_FILL |
| `--text-accent` | `color/text/accent` | `#0066FF` | TEXT_FILL |
| `--text-muted` | `color/text/muted` | `#777777` | TEXT_FILL |
| `--text-inverse` | `color/text/inverse` | `#FFFFFF` | TEXT_FILL |
| `--surface-light` | `color/surface/light` | `#F8F9FB` | FRAME_FILL, SHAPE_FILL |
| `--surface-white` | `color/surface/white` | `#FFFFFF` | FRAME_FILL, SHAPE_FILL |
| `--surface-accent` | `color/surface/accent` | `#0066FF` | FRAME_FILL, SHAPE_FILL |
| `--surface-dark` | `color/surface/dark` | `#111111` | FRAME_FILL, SHAPE_FILL |
| `--surface-clay` | `color/surface/clay` | `#E9EAF5` | FRAME_FILL, SHAPE_FILL |

## Typography (Cousine, Google Fonts)

| Style | CSS Class | Size (desktop) | Weight | Line Height | Figma Text Style |
|---|---|---|---|---|---|
| H1 | `.text-h1` | 47px | Bold 700 | 1.4 | `Display/H1` |
| H2 | `.text-h2` | 47px | Bold 700 | 1.4 | `Heading/H2` |
| H2 Upper | `.text-h2-upper` | 47px | Bold 700 | 1.4 | `Heading/H2-Upper` |
| Lead | `.text-lead` | 40px | Regular 400 | 1.6 | `Body/Lead` |
| Body | `.text-body` | 40px | Regular 400 | 1.6 | `Body/Default` |
| Accent | `.text-accent` | 40px | Bold 700 | 1.6 | `Body/Accent` |
| Caption | `.text-caption` | 32px | Regular 400 | 1.6 | `Body/Caption` |
| Nav | `.text-nav` | 16px | Medium 500 | 1.4 | `UI/Nav` |
| Small | `.text-small` | 14px | Regular 400 | 1.6 | `UI/Small` |

Mobile: all sizes use `clamp()` with ~35% reduction at minimum viewport.

## Effect Styles (Clay Shadows)

| CSS Variable | Figma Effect Style | Usage |
|---|---|---|
| `--shadow-clay-light` | `Effect/Clay/Light` | BentoCard |
| `--shadow-clay-deep` | `Effect/Clay/Deep` | CardStack |
| `--shadow-clay-btn` | `Effect/Clay/Button` | CTA buttons |
| `--shadow-clay-dark` | `Effect/Clay/Dark` | IconButton |

## Spacing & Radius

| Token | Value | Figma Variable |
|---|---|---|
| Container max | 1200px | `size/container/max` |
| Container padding | 20px | `size/container/padding` |
| Grid gap | 24px | `size/grid/gap` |
| Radius pill | 30px | `radius/pill` |
| Radius button | 20px | `radius/button` |
| Radius card | 32px | `radius/card` |
| Radius card inner | 24px | `radius/card-inner` |

## Component Library (Figma Phase 2)

| Component | Variants | States |
|---|---|---|
| Button | primary, secondary, outline, icon-round-dark | default, hover, pressed, disabled |
| BentoCard | white, accent, dark | — |
| CardStack | default | scroll fan-out (prototype) |
| FloatingPill | default, alt | — |
| ListItem | numbered | — |
| InfoRow | with thumbnail | — |
| AudienceCard | default | — |
| SiteHeader | desktop, mobile | — |
| CTABlock | light, inverted | — |

## Landing Sections (Figma Phase 3)

| Section | Frame Size | Background | File |
|---|---|---|---|
| Hero | 1440 × auto | light | `src/sections/HeroSection.tsx` |
| Bento (Problem/Solution/UseCases) | 1440 × auto | mixed | `src/sections/BentoSection.tsx` |
| Audience | 1440 × auto | dark `#111111` | `src/sections/AudienceSection.tsx` |
| Visualization | 1440 × auto | light | `src/sections/VisualizationSection.tsx` |
| Footer CTA | 1440 × auto | accent `#0066FF` | `src/components/ds/SiteFooter.tsx` |

Mobile breakpoint: 375px width, single column bento, stacked hero title.

## Figma File Structure

```
Pages:
├── Foundations     — color swatches, type scale, effect styles
├── Components      — component library with variants
├── Landing Desktop — 1440px full page
└── Landing Mobile  — 375px full page
```

Variable collections:
1. **Primitives** — raw color, spacing, radius values
2. **Semantic** — aliased tokens for light / accent / dark section modes
