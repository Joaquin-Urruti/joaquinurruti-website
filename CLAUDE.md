# CLAUDE.md

Personal website built with Astro (static output), htmx 4 and Alpine 3, in Spanish and English. See README.md for the commands, how to add content and how it is deployed.

## Architecture

- `src/content/{es,en}/`: pages, case studies and posts in MDX. `src/content.config.ts` validates their frontmatter.
- `src/components/content.ts`: components available in MDX without importing them (`Admonition`, `Cards`, `Card`, `Button`, `Icon`, `More`…).
- `src/layouts/Base.astro`: page structure and metadata. It keeps the `md-*` markup of Material for MkDocs.
- `src/lib/`: menu, texts of the interface in both languages, addresses and heading ids.
- `src/scripts/`: htmx navigation, Alpine components, search (Pagefind), diagrams (Mermaid) and analytics.
- `src/styles/`: `main.css` and `palette.css` are the compiled CSS of Material, so do not edit them. `extra.css` and `hero.css` are the customizations, and `site.css` has what this site adds.
- `src/pages/[...path].astro`: redirects from addresses of the previous site.

## Rules

- Published addresses and section ids must keep working. `src/lib/heading-ids.mjs` creates the ids as MkDocs did.
- htmx swaps `<body>` on each navigation. Code that depends on the content of the page belongs in `onPage()` in `src/scripts/main.ts`.
- Google Analytics counts each htmx navigation by itself, through browser history events. Do not send page views by hand.
- Block Google Analytics in automated browsers: production builds use the real property.
- Use the brand colors in Mermaid diagrams.
- Run `npm run build && npm test` after changing scripts or styles.

## Brand Guidelines

### Color Palette

| Token              | Hex       | Usage                                       |
|--------------------|-----------|---------------------------------------------|
| **Salmon**         | `#E88070` | Primary accent, CTAs, highlights            |
| **Lime Cream**     | `#D8FF85` | Secondary accent, tags, success states      |
| **Icy Blue**       | `#A8D0F8` | Tertiary accent, backgrounds, info elements |
| **Gunmetal**       | `#3A4040` | Body text, dark UI elements                 |
| **Majorelle Blue** | `#6E44FF` | Links, interactive elements, emphasis       |
| **Black**          | `#000000` | Headlines, high-contrast text               |
| **White**          | `#FFFFFF` | Backgrounds, light surfaces                 |

### Color Application Rules

- **Primary background**: White (`#FFFFFF`) or very light tints of Icy Blue for sections.
- **Body text**: Gunmetal (`#3A4040`) — never pure black for body copy in web/presentations.
- **Headlines**: Black (`#000000`) or Gunmetal depending on contrast needs.
- **Primary accent / CTAs**: Salmon (`#E88070`).
- **Secondary highlights**: Lime Cream (`#D8FF85`) — use sparingly, works well on dark backgrounds.
- **Links and interactive elements**: Majorelle Blue (`#6E44FF`).
- **Info panels, subtle backgrounds**: Icy Blue (`#A8D0F8`) at reduced opacity when needed.
- Avoid using more than 3 palette colors in a single section to keep the design clean.

### CSS Custom Properties

```css
:root {
  --color-salmon: #E88070;
  --color-lime-cream: #D8FF85;
  --color-icy-blue: #A8D0F8;
  --color-gunmetal: #3A4040;
  --color-majorelle-blue: #6E44FF;
  --color-black: #000000;
  --color-white: #FFFFFF;
}
```
