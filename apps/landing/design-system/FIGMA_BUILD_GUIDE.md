# Figma Build Guide — Logbook DS

Use this guide to recreate the design system in Figma when the Figma MCP plugin is available.

## Phase 0 — Discovery (complete)

- **Scope v1:** 10 color tokens, 9 text styles, 4 effect styles, 9 components, 5 landing frames
- **Code reference:** run `npm run dev` and inspect `http://localhost:5173`
- **Token sync:** see [DESIGN_TOKENS.md](./DESIGN_TOKENS.md)

## Phase 1 — Foundations

### 1a. Create pages

Rename Page 1 → `Foundations`, add pages: `Components`, `Landing Desktop`, `Landing Mobile`.

### 1b. Variable collection `Primitives`

Create color variables (hex values from DESIGN_TOKENS.md). Set scopes explicitly:
- Text colors → `TEXT_FILL`
- Surface colors → `FRAME_FILL`, `SHAPE_FILL`
- Spacing → `GAP`, `WIDTH_HEIGHT`
- Radius → `CORNER_RADIUS`

### 1c. Variable collection `Semantic`

Create aliases:
- `semantic/text/primary` → `color/text/primary`
- `semantic/surface/page` → `color/surface/light`
- Mode: `Light` (default), `Accent`, `Dark`

### 1d. Text styles

Font: **Cousine** (load Regular 400, Bold 700 from Google Fonts).

Create styles matching DESIGN_TOKENS.md table. Bind text fill to semantic color variables.

### 1e. Effect styles

Recreate clay shadows as drop shadow + inner shadow combinations:

**Clay/Light:**
- Drop: offset (8, 8), blur 24, #000 4%
- Drop: offset (-8, -8), blur 24, #FFF 100%
- Inner: offset (2, 2), blur 8, #FFF 80%
- Inner: offset (-2, -2), blur 8, #000 3%

Repeat for Deep, Button, Dark variants per tokens.css.

## Phase 2 — Components

Build on `Components` page at 1440px frame width.

### Button

Auto-layout frame, padding 10×20, radius 20, Cousine Bold 13px.
Variants property `Variant`: Primary | Secondary | Outline | IconRoundDark
Component set with hover state (translate Y -2px) and pressed (scale 0.9).

### BentoCard

320×auto min, padding 24, radius 32, clay-light effect, 2px white border 60%.
Variants: White | Accent | Dark

### CardStack

220×280 frame, 3 nested cards with rotations:
- Bottom: rotate -15°, translate (-20, 10), scale 0.9, #E0E5EC
- Middle: rotate -5°, translate (-10, 5), scale 0.95, #D0C8D8
- Top: rotate 8°, image fill + gradient overlay, label "Отчёт"

### FloatingPill, ListItem, InfoRow, AudienceCard, SiteHeader, CTABlock

Match React components in `src/components/ds/`. Use auto-layout throughout.

## Phase 3 — Landing Screens

### Desktop (1440px)

Assemble on `Landing Desktop` page:
1. Header (logo, 6 nav links, search, lang, signup)
2. Hero (4 pills, split title ЛОГ/БУК, card stack, subtext + CTA + expertise)
3. Bento 3-col grid (Problem | Solution | Use Cases)
4. Audience dark section (3 cards)
5. Visualization (video + drag-drop)
6. Footer CTA accent band

Use real copy from TZ_Landing_Logbook.pdf.

### Mobile (375px)

Duplicate desktop frame, resize to 375px:
- Bento → 1 column
- Hero title → stacked (ЛОГ above БУК)
- Nav → hidden, hamburger placeholder
- Font sizes at clamp minimum

## Phase 4 — Validation

- [ ] All fills bound to variables (no hardcoded hex on components)
- [ ] Text styles applied (no detached font overrides)
- [ ] Effect styles on cards and buttons
- [ ] Code syntax set on variables matching CSS var names
- [ ] Side-by-side screenshot compare with `npm run dev`

## Automated creation (when MCP available)

```
1. create_new_file → "Logbook Design System"
2. use_figma → Phase 1 foundations script
3. use_figma → Phase 2 components (parallel per component)
4. use_figma → Phase 3 landing assembly
```

Authenticate Figma MCP: `mcp_auth` on server `plugin-figma-figma`, then call `whoami` for planKey.
