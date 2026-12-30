import { defineCollection } from 'astro:content'
import { glob } from 'astro/loaders'
import { z } from 'astro/zod'

// Ids are "<lang>/<path>"; the same path in another language is the translation.
const mdx = (pattern: string) =>
  glob({ base: './src/content', pattern, generateId: ({ entry }) => entry.replace(/\.mdx$/, '') })

const base = z.object({ title: z.string(), description: z.string() })

// Home, portfolio index and projects.
const pages = defineCollection({
  loader: mdx('{es,en}/{index,portfolio/**/*}.mdx'),
  schema: base,
})

const posts = defineCollection({
  loader: mdx('{es,en}/blog/*.mdx'),
  schema: base.extend({
    date: z.coerce.date(),
    // Published path below /<lang>/blog/. Written by hand so editing the title never changes the URL.
    slug: z.string().regex(/^\d{4}\/\d{2}\/\d{2}\/[^/]+$/).transform((slug) => slug.normalize('NFC')),
    categories: z.array(z.string().regex(/[\p{L}\p{N}]/u, 'A category needs a letter or a digit for its address')).min(1),
  }).refine(({ date, slug }) => slug.startsWith(date.toISOString().slice(0, 10).replaceAll('-', '/')), 'The slug must start with the date of the post'),
})

export const collections = { pages, posts }
