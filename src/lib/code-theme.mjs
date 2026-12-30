// Shiki theme that follows Material's code colours, so both schemes share the same HTML.
const color = (name) => `var(--md-code-hl-${name}-color)`

const scopes = {
  comment: ['comment', 'punctuation.definition.comment', 'string.quoted.docstring'],
  string: ['string', 'punctuation.definition.string', 'constant.character.format.placeholder'],
  special: ['constant.character.escape'],
  number: ['constant.numeric'],
  keyword: ['keyword.control', 'storage.type.class', 'storage.type.function', 'storage.modifier', 'keyword.other'],
  operator: ['keyword.operator'],
  punctuation: ['punctuation', 'meta.brace'],
  constant: ['support.function.builtin', 'support.type', 'variable.language'],
  function: ['entity.name.function', 'entity.name.type.class', 'entity.name.class'],
  variable: ['variable.other.normal.shell', 'variable.parameter.positional.shell', 'punctuation.definition.variable.shell'],
}

// Shell commands and their arguments stay plain, as in the original.
const plain = ['entity.name.command.shell', 'string.unquoted.argument']

export default {
  name: 'material',
  type: 'dark',
  fg: 'var(--md-code-fg-color)',
  bg: 'var(--md-code-bg-color)',
  settings: [
    ...Object.entries(scopes).map(([name, scope]) => ({ scope, settings: { foreground: color(name) } })),
    { scope: plain, settings: { foreground: 'var(--md-code-fg-color)' } },
  ],
}
