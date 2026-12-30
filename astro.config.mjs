import { copyFile, rename, rm } from 'node:fs/promises'
import { satteri } from '@astrojs/markdown-satteri'
import mdx from '@astrojs/mdx'
import sitemap from '@astrojs/sitemap'
import { defineConfig, fontProviders } from 'astro/config'
import codeTheme from './src/lib/code-theme.mjs'
import { headingIds } from './src/lib/heading-ids.mjs'

const font = {
  provider: fontProviders.google(),
  styles: ['normal', 'italic'],
  subsets: ['latin'],
  display: 'fallback',
}

// Addresses that were already published and that Astro does not generate by itself.
const publishedFiles = {
  name: 'published-files',
  hooks: {
    'astro:build:done': async ({ dir }) => {
      const file = (path) => new URL(path, dir)
      await rename(file('sitemap-0.xml'), file('sitemap.xml'))
      await rm(file('sitemap-index.xml'))
      for (const lang of ['es', 'en']) await copyFile(file('404.html'), file(`${lang}/404.html`))
    },
  },
}

export default defineConfig({
  site: 'https://joaquinurruti.com',
  output: 'static',
  trailingSlash: 'always',
  // Astro's default would drop the whitespace between inline elements.
  compressHTML: true,
  // Quotes and dashes are published exactly as written.
  integrations: [
    mdx({ smartypants: false }),
    // Leaves out the redirects: everything outside /es/ and /en/, and the old project-N addresses.
    sitemap({ filter: (page) => /^\/(es|en)\/(?!.*\/project-\d+\/$)/.test(new URL(page).pathname) }),
    publishedFiles,
  ],
  markdown: {
    processor: satteri({ hastPlugins: [headingIds] }),
    // Mermaid fences are rendered in the browser.
    syntaxHighlight: { type: 'shiki', excludeLangs: ['mermaid'] },
    shikiConfig: { theme: codeTheme },
  },
  // Mermaid is one large chunk that only pages with a diagram download.
  vite: { build: { chunkSizeWarningLimit: 700 } },
  fonts: [
    { ...font, name: 'Raleway', cssVariable: '--font-raleway', weights: ['300 700'] },
    { ...font, name: 'Roboto Mono', cssVariable: '--font-roboto-mono', weights: ['400 700'], fallbacks: ['monospace'] },
  ],
})
