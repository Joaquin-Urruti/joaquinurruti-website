# joaquinurruti.com

Personal website of Joaquín Urruti, in Spanish and English: case studies and a blog about geospatial analysis, data engineering and AI.

It is a static site built with [Astro](https://astro.build), [htmx](https://htmx.org) and [Alpine.js](https://alpinejs.dev). The design comes from [Material for MkDocs](https://squidfunk.github.io/mkdocs-material/), whose compiled CSS is reused.

## Development

Requires Node 24.

```bash
npm ci
npm run dev       # http://localhost:4321/es/, without search
npm run build     # builds the site and its search index into dist/
npm run preview   # serves dist/, with search
npm test          # browser checks of dist/, needs Google Chrome
```

`npm run preview` loads the real Google Analytics, so its visits are counted.

## Content

Everything is in `src/content/<language>/`, as MDX. Files with the same name in both languages are translations of each other. Images are in `src/assets/`.

- **Blog post:** add a file to `blog/`. It appears in the blog, its categories and the archive by itself.
- **Case study:** add a file to `portfolio/projects/`, its slug to the list in `src/lib/nav.ts`, which sets the order of the menu, and a card to `portfolio/index.mdx`.

A blog post starts like this:

```yaml
---
title: Title of the post
description: One sentence for search engines and social networks.
date: 2026-01-03
categories:
  - Python
slug: 2026/01/03/title-of-the-post
---
```

The slug is the published address: it starts with the date and should not change afterwards. `<More />` marks where the excerpt of the blog index ends. A post and its translation must list their categories in the same order.

## Deployment

A push to `main` builds the site and publishes it to the `gh-pages` branch, which GitHub Pages serves. Pull requests are only built.
