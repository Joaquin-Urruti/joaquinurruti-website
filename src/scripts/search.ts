import Alpine from 'alpinejs'
import { gtag } from './analytics'

interface Section {
  title: string
  url: string
  excerpt: string
  plain_excerpt: string
  weighted_locations: { balanced_score: number }[]
}
interface Page {
  url: string
  meta: { title: string }
  sub_results: Section[]
}
interface Pagefind {
  init(): Promise<void>
  /** Resolves to null when a newer search replaced this one. */
  debouncedSearch(query: string): Promise<{ results: { data(): Promise<Page> }[] } | null>
}
type Texts = Record<'placeholder' | 'none' | 'one' | 'other' | 'error', string>

const checkbox = (name: string) => document.querySelector<HTMLInputElement>(`#__${name}`)!

/** Opens or closes the drawer or the search. Their state lives in a checkbox, which also works without JavaScript. */
export function setToggle(name: 'drawer' | 'search', open: boolean) {
  if (checkbox(name).checked !== open) checkbox(name).click()
}

// The Pagefind CLI writes this file after the build, so it must not be bundled.
const script = '/pagefind/pagefind.js'
let pagefind: Promise<Pagefind> | undefined

const load = () =>
  (pagefind ??= import(/* @vite-ignore */ script)
    .then(async (module: Pagefind) => {
      await module.init()
      return module
    })
    .catch((error) => {
      pagefind = undefined
      throw error
    }))

const escape = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')

/** Words highlighted in an excerpt. */
const matches = ({ excerpt }: Section) =>
  [...excerpt.matchAll(/<mark>(.*?)<\/mark>/g)].flatMap(([, text]) => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])

/** Pagefind escapes and highlights the excerpts, but returns titles as plain text. */
function render(section: Section, tag: 'h1' | 'h2', title: string, withText = true) {
  const { url, excerpt, plain_excerpt } = section
  const found = matches(section)
  const words = title.split(/([\p{L}\p{N}]+)/u).map((word) => (found.includes(word.toLowerCase()) ? `<mark>${word}</mark>` : escape(word)))
  // The excerpt of a section can start with its own heading.
  const repeated = plain_excerpt.startsWith(escape(title)) ? title.split(' ').length : 0
  const text = withText ? `<p>${excerpt.split(' ').slice(repeated).join(' ')}</p>` : ''
  return { url, html: `<${tag}>${words.join('')}</${tag}>${text}` }
}

const score = (section: Section) => section.weighted_locations.reduce((sum, { balanced_score }) => sum + balanced_score, 0)

/** The page, its best section and the rest of them, as the original theme groups them. */
function group({ url, meta, sub_results }: Page) {
  const sections = sub_results.toSorted((a, b) => score(b) - score(a))
  const isIntro = (section: Section) => section.url === url
  const [best, ...more] = sections.filter((section) => !isIntro(section)).map((section) => render(section, 'h2', section.title))
  const { html } = render(sections[0], 'h1', meta.title, isIntro(sections[0]))
  return isIntro(sections[0]) ? { url, html, best: [], more: best ? [best, ...more] : [] } : { url, html, best: [best], more }
}

/** On small screens the search covers the page, which has to stay still behind it. */
const SMALL = matchMedia('(max-width: 59.984375em)')
let lockTimer: number
let scrollPosition = 0
function lockPage(lock: boolean) {
  clearTimeout(lockTimer)
  const { body } = document
  if (lock && SMALL.matches) {
    // Fixing <body> moves the page to the top, so wait until the search has covered it.
    lockTimer = window.setTimeout(() => {
      scrollPosition = scrollY
      body.toggleAttribute('data-md-scrolllock', true)
    }, 400)
  } else if (body.hasAttribute('data-md-scrolllock')) {
    body.removeAttribute('data-md-scrolllock')
    scrollTo(0, scrollPosition)
  }
}
SMALL.addEventListener('change', () => lockPage(checkbox('search').checked))

Alpine.data('search', (texts: Texts) => ({
  open: false,
  query: '',
  pending: false,
  status: texts.placeholder,
  pages: [] as ReturnType<typeof group>[],
  opener: null as HTMLElement | null,
  reported: '',

  init() {
    this.$watch('query', () => this.search())
    checkbox('search').addEventListener('change', () => {
      this.open = checkbox('search').checked
      lockPage(this.open)
      if (!this.open) {
        const term = this.query.trim()
        if (term && term !== this.reported) gtag('event', 'search', { search_term: term })
        this.reported = term
        return
      }
      this.$refs.input.focus()
      load().catch(() => {})
    })
  },

  async search() {
    const query = this.query.trim()
    this.pending = !!query
    if (!query) return this.show([], texts.placeholder)
    try {
      const found = await (await load()).debouncedSearch(query)
      const all = found && (await Promise.all(found.results.map((result) => result.data())))
      if (!all || query !== this.query.trim()) return
      // Without a real match, Pagefind falls back to any word that starts like the query, even a single letter.
      const isMatch = (section: Section) => matches(section).some((word) => word.length >= Math.min(3, query.length))
      const pages = all.map((page) => ({ ...page, sub_results: page.sub_results.filter(isMatch) })).filter((page) => page.sub_results.length)
      const status = pages.length === 0 ? texts.none : pages.length === 1 ? texts.one : texts.other.replace('#', `${pages.length}`)
      this.show(pages.map(group), status)
    } catch {
      if (query === this.query.trim()) this.show([], texts.error)
    }
  },

  show(pages: ReturnType<typeof group>[], status: string) {
    const { input, list } = this.$refs
    // The focused result is about to be replaced.
    if (list.contains(document.activeElement)) input.focus()
    this.pending = false
    this.pages = pages
    this.status = status
  },

  onFocus() {
    setToggle('search', true)
  },

  onFocusIn({ relatedTarget }: FocusEvent) {
    if (!this.$root.contains(relatedTarget as Node)) this.opener = relatedTarget as HTMLElement | null
  },

  onFocusOut({ relatedTarget }: FocusEvent) {
    if (relatedTarget && relatedTarget !== checkbox('search') && !this.$root.contains(relatedTarget as Node)) setToggle('search', false)
  },

  onShortcut(event: KeyboardEvent) {
    if (!['f', 's', '/'].includes(event.key) || event.ctrlKey || event.metaKey || event.altKey) return
    const editing = (event.target as Element).matches('input:not([type=checkbox]), textarea, select, [contenteditable]')
    if (editing || checkbox('drawer').checked) return
    event.preventDefault()
    setToggle('search', true)
    ;(this.$refs.input as HTMLInputElement).select()
  },

  onKey(event: KeyboardEvent) {
    const { key } = event
    const { input, list } = this.$refs
    if (event.isComposing) return
    if (!checkbox('search').checked) return this.onShortcut(event)
    if (key === 'Escape') {
      const { opener } = this
      setToggle('search', false)
      if (opener?.isConnected) opener.focus({ preventScroll: true })
      else (document.activeElement as HTMLElement).blur()
    } else if (key === 'ArrowDown' || key === 'ArrowUp') {
      event.preventDefault()
      const stops = [input, ...list.querySelectorAll<HTMLElement>(':not(details) > [href], summary, details[open] [href]')]
      const step = key === 'ArrowDown' ? 1 : -1
      stops[(Math.max(0, stops.indexOf(event.target as HTMLElement)) + step + stops.length) % stops.length].focus()
    } else if (key.length === 1 && key !== ' ' && !event.ctrlKey && !event.metaKey && !event.altKey) {
      input.focus()
    }
  },

  /** Enter in the text field opens the first result. */
  onSubmit() {
    if (!this.pending) this.$refs.list.querySelector<HTMLElement>('[href]')?.click()
  },
}))
