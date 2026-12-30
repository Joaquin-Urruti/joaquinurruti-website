import type { MarkdownHeading } from 'astro'

export interface TocItem extends MarkdownHeading {
  children: TocItem[]
}

/** Nest the headings below H1. */
export function buildToc(headings: MarkdownHeading[]) {
  const root: TocItem[] = []
  const open: TocItem[] = []
  for (const heading of headings.filter(({ depth }) => depth > 1)) {
    const item = { ...heading, children: [] }
    while (open.length && open.at(-1)!.depth >= heading.depth) open.pop()
    ;(open.at(-1)?.children ?? root).push(item)
    open.push(item)
  }
  return root
}
