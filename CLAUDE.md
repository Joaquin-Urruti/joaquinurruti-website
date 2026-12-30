# CLAUDE.md

Personal website built with Hugo, in Spanish and English, using the compiled CSS and JavaScript of Material for MkDocs 9.7.6. See README.md for the commands, how to add content and how it is deployed.

## Architecture

- `content/{es,en}/`: pages, case studies and posts in Markdown. Every file has its counterpart in the other language.
- `hugo.yaml`: languages, menu, image quality and mounts. `i18n/`: texts of the interface.
- `layouts/`: templates that reproduce the HTML of Material for MkDocs, which its CSS and JavaScript depend on.
- `layouts/_partials/image.html`: resizes the images of `assets/` and converts them to WebP.
- `layouts/_partials/root-redirects.html` and `layouts/alias.html`: redirects from addresses of the previous site.
- `assets/javascripts/bundle.*.min.js` and `static/assets/stylesheets/`: compiled files of Material, so do not edit them. `layouts/_partials/bundle.html` changes one selector of the bundle at build time.
- `static/stylesheets/`: `extra.css` and `hero.css` are the customizations, and `site.css` has what this site adds. `static/javascripts/site.js` does the same for scripts.

## Rules

- Published addresses and section ids must keep working.
- Material swaps the content on each navigation without reloading the page or replacing the header. Code that depends on the page belongs in a `document$` subscription.
- Google Analytics counts each of those navigations through `location$`. Do not send page views by hand.
- Block Google Analytics in automated browsers when the build includes the real key.
- Use the brand colors in Mermaid diagrams.
- Build with `./build.sh`, not with `hugo` alone: it also creates the root 404 page and the compressed sitemaps.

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
