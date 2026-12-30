const themeVariables = {
  primaryColor: '#D8FF85',
  primaryTextColor: '#000000',
  primaryBorderColor: '#3A4040',
  lineColor: '#3A4040',
  secondaryColor: '#D8FF85',
  tertiaryColor: '#D8FF85',
  nodeTextColor: '#000000',
}
let count = 0

/** Mermaid is large, so it is only downloaded by pages that have a diagram. */
export async function renderDiagrams(nodes: HTMLElement[]) {
  if (!nodes.length) return
  try {
    const { default: mermaid } = await import('mermaid')
    mermaid.initialize({ startOnLoad: false, theme: 'base', themeVariables, suppressErrorRendering: true })
    for (const node of nodes) {
      // The reader can leave the page while Mermaid downloads.
      if (!node.isConnected) return
      try {
        const { svg } = await mermaid.render(`mermaid-${count++}`, node.textContent!)
        node.innerHTML = svg
      } catch (error) {
        console.warn('Diagram left as text:', error)
      }
    }
  } catch (error) {
    console.warn('Mermaid could not be loaded:', error)
  }
}
