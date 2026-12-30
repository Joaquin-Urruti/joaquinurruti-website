const files = import.meta.glob<string>('../icons/**/*.svg', { query: '?raw', import: 'default', eager: true })

/** Inline SVG for a Material icon name such as "material/coffee". */
export function icon(name: string) {
  const svg = files[`../icons/${name}.svg`]
  if (!svg) throw new Error(`Unknown icon "${name}": add src/icons/${name}.svg`)
  return svg.trim()
}
