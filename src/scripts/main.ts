import Alpine from 'alpinejs'
import htmx from 'htmx.org'
import { startAnalytics } from './analytics'
import { renderDiagrams } from './mermaid'
import { setToggle } from './search'

const DESKTOP = matchMedia('(min-width: 76.25em)')
const $$ = <T extends HTMLElement>(selector: string) => [...document.querySelectorAll<T>(selector)]

Alpine.data('palette', () => ({
  scheme: document.body.dataset.mdColorScheme!,
  init() {
    this.$watch('scheme', (scheme: string) => {
      document.body.dataset.mdColorScheme = scheme
      try {
        localStorage.setItem('theme', scheme)
      } catch {
        // Storage can be blocked; the theme then lasts until the next full page load.
      }
    })
  },
}))

/** Header, tabs, sidebar and table of contents states that depend on the scroll position. */
function onScroll() {
  const scrolled = scrollY >= 10
  const header = document.querySelector<HTMLElement>('.md-header')!
  const heading = document.querySelector('.md-content h1')
  header.classList.toggle('md-header--shadow', scrolled || !DESKTOP.matches)
  header
    .querySelector('.md-header__title')!
    .classList.toggle('md-header__title--active', !!heading && heading.getBoundingClientRect().bottom < header.offsetHeight)
  document.querySelector<HTMLElement>('.md-tabs')!.hidden = scrolled || !DESKTOP.matches

  const bottom = Math.min(innerHeight, document.querySelector('.md-main')!.getBoundingClientRect().bottom)
  for (const sidebar of $$('.md-sidebar')) {
    const wrap = sidebar.querySelector<HTMLElement>('.md-sidebar__scrollwrap')!
    wrap.style.height = DESKTOP.matches ? `${bottom - wrap.getBoundingClientRect().top - parseFloat(getComputedStyle(sidebar).paddingBottom)}px` : ''
  }
  markSections(header)
}

/** Marks the sections already read, and the last of them as the current one, in the table of contents. */
function markSections(header: HTMLElement) {
  const main = document.querySelector('.md-main')!
  const line = header.offsetHeight + 0.8 * (main.firstElementChild!.getBoundingClientRect().top - main.getBoundingClientRect().top)
  // Browsers round these values differently.
  const atEnd = scrollY + innerHeight >= document.body.offsetHeight - 1
  const links = $$<HTMLAnchorElement>('[data-md-component=toc] a')
  const passed = links.filter(({ hash }) => {
    const target = document.getElementById(decodeURIComponent(hash.slice(1)))
    return target && (atEnd || target.getBoundingClientRect().top < line)
  })
  for (const link of links) {
    link.classList.toggle('md-nav__link--passed', passed.includes(link))
    link.classList.toggle('md-nav__link--active', link === passed.at(-1))
  }
}

/** Runs on the first load and after every htmx navigation. Alpine initialises new elements by itself. */
function onPage() {
  onScroll()
  const current = document.querySelector<HTMLElement>('.md-sidebar--primary a.md-nav__link--active')
  const wrap = current?.closest('.md-sidebar__scrollwrap')
  if (current?.clientHeight && wrap) {
    wrap.scrollTop += current.getBoundingClientRect().top - wrap.getBoundingClientRect().top - wrap.clientHeight / 2
  }
  makeCodeFocusable()
  renderDiagrams($$('.mermaid-custom'))
}

/** Not every browser lets the keyboard scroll a wide block of code that cannot receive the focus. */
function makeCodeFocusable() {
  for (const code of $$('.highlight code')) {
    if (code.scrollWidth > code.clientWidth) code.tabIndex = 0
    else code.removeAttribute('tabindex')
  }
}

/** htmx only restores history entries that have this state; the browser creates entries without it for sections of a page. */
function markHistoryEntry() {
  if (!history.state?.htmx) history.replaceState({ htmx: true }, '')
}

addEventListener('scroll', onScroll, { passive: true })
addEventListener('resize', onScroll)
addEventListener('resize', makeCodeFocusable)
// <body> outlives the navigations. Its height changes when a diagram renders or a question opens.
new ResizeObserver(onScroll).observe(document.body)
addEventListener('hashchange', markHistoryEntry)
DESKTOP.addEventListener('change', () => setToggle('drawer', false))

document.addEventListener(
  'click',
  (event) => {
    const link = (event.target as Element).closest('a[href]')
    if (!(link instanceof HTMLAnchorElement)) return
    const newTab = event.ctrlKey || event.metaKey || event.shiftKey || event.altKey
    const samePage = link.hash && link.href.split('#')[0] === location.href.split('#')[0]
    // Left to the browser: htmx 4.0.2 blocks clicks with a modifier key, and would request the current page
    // again to show one of its sections. Every page address ends in a slash; anything else is a file.
    if (newTab || samePage || !link.pathname.endsWith('/')) event.stopPropagation()
    // Search results are created in the browser, so htmx does not know them.
    else if (link.closest('.md-search')) htmx.process(link)
    if (!newTab && link.closest('.md-sidebar--primary, .md-search')) {
      setToggle('drawer', false)
      setToggle('search', false)
    }
  },
  true,
)

// While the drawer is open, the keyboard stays in it, starting at the control of the panel on top.
document.addEventListener('change', ({ target }) => {
  if (!(target instanceof HTMLInputElement) || target.id !== '__drawer') return
  for (const element of $$('#__search, [data-md-component=skip], .md-header, .md-tabs, .md-content, .md-footer')) element.inert = target.checked
  if (target.checked) $$('.md-sidebar--primary .md-nav__toggle:checked').at(-1)?.focus()
})

document.addEventListener('keydown', (event) => {
  const target = event.target as HTMLElement
  const drawer = document.querySelector<HTMLInputElement>('#__drawer')!
  if (event.key === 'Escape' && drawer.checked) {
    setToggle('drawer', false)
    drawer.focus({ preventScroll: true })
  } else if (event.key === 'Escape' && target.closest('.md-select')) {
    target.blur()
  } else if (event.key === 'Enter' ? target.matches('label, .md-toggle') : event.key === ' ' && target.matches('label')) {
    event.preventDefault()
    target.click()
  }
})

interface RequestContext {
  text: string
  request: { action: string; anchor?: string }
}
const contextOf = (event: Event): RequestContext | undefined => (event as CustomEvent).detail.ctx

/** Follows a link as the browser would, without htmx. */
const loadPage = ({ request }: RequestContext) => location.assign(request.action + (request.anchor ? `#${request.anchor}` : ''))

/** htmx only updates the title. The rest of the metadata is what browsers and extensions share or save. */
function updateHead(html: string) {
  const metadata = 'meta[name], meta[property], link[rel=canonical], link[rel=alternate], script[type="application/ld+json"]'
  const { head } = new DOMParser().parseFromString(html, 'text/html')
  document.head.querySelectorAll(metadata).forEach((element) => element.remove())
  document.head.append(...head.querySelectorAll(metadata))
}

let latest: RequestContext | undefined
document.addEventListener('htmx:before:request', (event) => {
  latest = contextOf(event)
})

document.addEventListener('htmx:before:swap', (event) => {
  const ctx = contextOf(event)!
  // hx-sync cancels the previous click, but not a pending "back" or "forward".
  if (ctx !== latest) return event.preventDefault()
  // Redirects and pages in another language need a full load, because a swap keeps <html> and <head>.
  if (ctx.text.match(/<html[^>]* lang="?(\w+)/)?.[1] !== document.documentElement.lang) {
    event.preventDefault()
    return loadPage(ctx)
  }
  // Back and forward replace the attributes of <body>, which would reset the theme.
  for (const { fragment } of (event as CustomEvent).detail.tasks) {
    fragment.querySelector('body')?.setAttribute('data-md-color-scheme', document.body.dataset.mdColorScheme!)
  }
})

// As in the browser, a link to the current page does not add a history entry.
document.addEventListener('htmx:before:history:update', (event) => {
  const { history: update } = (event as CustomEvent).detail
  if (new URL(update.path, location.href).href === location.href) update.type = 'replace'
})

// The browser restores the position on back and forward before the page is swapped in, when it can be too short for it.
const positions = new Map<string, number>()
let traversal: NavigateEvent | undefined
window.navigation?.addEventListener('navigate', (event) => {
  if (event.navigationType === 'traverse') setToggle('search', false)
  positions.set(navigation.currentEntry!.key, scrollY)
  traversal = event.navigationType === 'traverse' && !event.hashChange ? event : undefined
})
document.addEventListener('htmx:after:swap', (event) => {
  const { request, text } = contextOf(event)!
  updateHead(text)
  if (traversal) {
    const position = positions.get(navigation.currentEntry!.key)
    // Unknown after a full load, which empties the map.
    if (position === undefined) traversal.scroll()
    else scrollTo(0, position)
  }
  traversal = undefined
  if (request.anchor) {
    // htmx does not find ids with accents and does not update :target, which sets the scroll margin.
    location.replace(`#${request.anchor}`)
    request.anchor = undefined
    markHistoryEntry()
  }
  onPage()
})

document.addEventListener('htmx:error', (event) => {
  const ctx = contextOf(event)
  if (ctx?.request.action && ctx === latest) loadPage(ctx)
})

startAnalytics()
Alpine.start()
// Alpine only cleans up removed elements that it has visited, and start() visits just the x-data ones.
Alpine.initTree(document.body)
markHistoryEntry()
onPage()
