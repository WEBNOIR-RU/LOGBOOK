---
name: Pristine Intelligence
colors:
  surface: '#f9f9f9'
  surface-dim: '#dadada'
  surface-bright: '#f9f9f9'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#f3f3f3'
  surface-container: '#eeeeee'
  surface-container-high: '#e8e8e8'
  surface-container-highest: '#e2e2e2'
  on-surface: '#1b1b1b'
  on-surface-variant: '#4c4546'
  inverse-surface: '#303030'
  inverse-on-surface: '#f1f1f1'
  outline: '#7e7576'
  outline-variant: '#cfc4c5'
  surface-tint: '#5e5e5e'
  primary: '#000000'
  on-primary: '#ffffff'
  primary-container: '#1b1b1b'
  on-primary-container: '#848484'
  inverse-primary: '#c6c6c6'
  secondary: '#5d5f5d'
  on-secondary: '#ffffff'
  secondary-container: '#e2e3e1'
  on-secondary-container: '#636563'
  tertiary: '#000000'
  on-tertiary: '#ffffff'
  tertiary-container: '#1b1b1b'
  on-tertiary-container: '#848484'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#e2e2e2'
  primary-fixed-dim: '#c6c6c6'
  on-primary-fixed: '#1b1b1b'
  on-primary-fixed-variant: '#474747'
  secondary-fixed: '#e2e3e1'
  secondary-fixed-dim: '#c6c7c5'
  on-secondary-fixed: '#1a1c1b'
  on-secondary-fixed-variant: '#454746'
  tertiary-fixed: '#e2e2e2'
  tertiary-fixed-dim: '#c6c6c6'
  on-tertiary-fixed: '#1b1b1b'
  on-tertiary-fixed-variant: '#474747'
  background: '#f9f9f9'
  on-background: '#1b1b1b'
  surface-variant: '#e2e2e2'
  accent-emerald: '#10B981'
  accent-purple: '#A855F7'
  accent-blue: '#3B82F6'
  surface-panel: '#F3F2EF'
  surface-card: '#FCFCFB'
  border-muted: '#E7E7E4'
typography:
  display-xl:
    fontFamily: Cousine
    fontSize: 64px
    fontWeight: '700'
    lineHeight: '1.1'
    letterSpacing: -0.04em
  display-xl-mobile:
    fontFamily: Cousine
    fontSize: 40px
    fontWeight: '700'
    lineHeight: '1.1'
    letterSpacing: -0.03em
  headline-lg:
    fontFamily: Cousine
    fontSize: 32px
    fontWeight: '700'
    lineHeight: '1.2'
  headline-md:
    fontFamily: Cousine
    fontSize: 24px
    fontWeight: '700'
    lineHeight: '1.3'
  body-lg:
    fontFamily: Cousine
    fontSize: 18px
    fontWeight: '400'
    lineHeight: '1.6'
  body-md:
    fontFamily: Cousine
    fontSize: 14px
    fontWeight: '400'
    lineHeight: '1.5'
  label-caps:
    fontFamily: Cousine
    fontSize: 11px
    fontWeight: '700'
    lineHeight: '1.0'
    letterSpacing: 0.1em
  mono-metric:
    fontFamily: Cousine
    fontSize: 12px
    fontWeight: '400'
    lineHeight: '1.0'
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  base: 8px
  gutter: 32px
  margin-desktop: 48px
  margin-mobile: 16px
  max-width: 1440px
---

## Brand & Style

The design system for this product is rooted in the concept of "Pristine Intelligence." It combines the technical rigor of a logbook with the sophisticated, effortless feel of modern artificial intelligence. The aesthetic is defined as **High-End Corporate Minimalism**, utilizing heavy whitespace and a monochromatic foundation to project authority and clarity.

The visual narrative is supported by:
- **Glassmorphism:** Navigation rails and modal overlays use high-diffusion backdrop blurs to maintain context while isolating focus.
- **Tonal Layering:** Depth is communicated through subtle shifts in surface color rather than traditional drop shadows, creating a "stacked paper" effect.
- **Technical Precision:** The use of monospaced typography throughout ensures every piece of data feels calculated, deliberate, and part of a larger neural system.

## Colors

The palette is anchored by a warm, organic off-white background that prevents the interface from feeling clinical. 

- **Foundation:** The primary canvas is `#F7F7F5`. Interaction layers and containers use `#F3F2EF` and `#FCFCFB` to create a hierarchical stack.
- **Core:** Pure Black (`#000000`) is the sole color for high-emphasis text and primary action triggers, ensuring absolute legibility.
- **AI Accents:** Emerald, Purple, and Blue are reserved strictly for AI-driven states, such as active processing, data synthesis, or neural status indicators. These colors should often be applied as soft glows or thin, vibrant strokes.

## Typography

The system uses **Cousine** (Monospace) across all levels to reinforce the "logbook" metaphor and technical precision of the product. 

All text content is in **Russian**. Headlines should be styled with a "locked" appearance, using bold weights and tight line heights. For body text, the monospaced nature of the font requires generous line spacing to maintain readability in long-form reports. 

Label styles should use uppercase (all-caps) with increased letter spacing to distinguish metadata from content.

## Layout & Spacing

The layout follows a **Fixed Grid** model with a generous 1440px maximum width. It relies on an 8px base unit for consistent rhythm.

- **Desktop:** A sidebar-oriented navigation (280px width) anchors the layout. Content is grouped into logical modules with 32px gutters. Large vertical gaps (120px+) are used between distinct content sections to maintain the minimalist "pristine" aesthetic.
- **Mobile:** The layout collapses into a single column. The sidebar transforms into a glassmorphic bottom bar or a full-screen overlay. Side margins are reduced to 16px to maximize the utility of the monospaced text.

## Elevation & Depth

Visual hierarchy is established through a combination of **Tonal Stacking** and **Backdrop Blurs**.

1.  **Level 0 (Base):** `#F7F7F5` — The main application background.
2.  **Level 1 (Panels):** `#F3F2EF` — Large layout blocks, such as sidebars or secondary content areas.
3.  **Level 2 (Cards):** `#FCFCFB` — Individual units of information. These feature a 1px solid border of `#E7E7E4`.
4.  **Level 3 (Interactive):** Glassmorphic surfaces with a 24px-32px backdrop blur and 40% white opacity for floating menus and tooltips.

Shadows are avoided entirely, except for extreme focus states (modals), where a highly diffused, low-opacity (5%) neutral shadow may be applied to separate the surface from the backdrop.

## Shapes

The design system utilizes a "Soft Modern" shape language. 

- **Primary Containers:** 0.5rem (8px) or 1rem (16px) corner radii are standard for cards and panels, providing a balanced, professional feel.
- **Interactive Controls:** Buttons, input fields, and tags use a fully rounded (pill-shaped) profile to contrast against the rigid, monospaced typography.
- **Nested Elements:** Any element inside a card should have a radius 4px smaller than its parent to maintain visual nesting harmony.

## Components

- **Buttons:** 
  - *Primary:* Solid Black background, White text. Pill-shaped.
  - *Secondary:* Transparent background with a 1px Black border.
  - *AI-Action:* Subtle gradient border using accent colors with a glassmorphic background.
- **Input Fields:** Minimalist design with only a bottom border (`#E7E7E4`) in resting state, moving to a full pill-shaped border on focus.
- **Chips/Tags:** Small pill-shaped containers with `label-caps` typography. AI-related tags use a soft glow (box-shadow with accent color).
- **Lists:** Data-heavy lists use the `mono-metric` font size. Horizontal dividers are 1px thick and use the `#E7E7E4` color.
- **Cards:** Clean, white surfaces with no shadows. Content within cards is aligned to a strict internal 24px padding.
- **AI Visualizers:** Monospaced data streams and vertical bar charts using the accent palette to represent neural processing or audio levels.