export const headingId = (text) =>
  text
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .toLowerCase()
    .replace(/[-\s]+/g, '-')

/** Gives headings the same ids as the original MkDocs site, so that published links to a section keep working. */
export function headingIds() {
  const used = new Set()
  return {
    name: 'mkdocs-heading-ids',
    element: {
      filter: ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'],
      visit(node, ctx) {
        const base = headingId(ctx.textContent(node))
        // MkDocs numbers the headings that repeat an id or have none.
        let id = base
        for (let n = 1; !id || used.has(id); n++) id = `${base}_${n}`
        used.add(id)
        ctx.setProperty(node, 'id', id)
      },
    },
  }
}
