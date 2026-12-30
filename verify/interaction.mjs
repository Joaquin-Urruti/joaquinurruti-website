// Browser checks of the htmx + Alpine + Mermaid + Analytics behaviour of a production build.
// Usage: [BROWSER=webkit|firefox] node verify/interaction.mjs [dist] [text in the scenario name]
import { chromium, firefox, webkit } from 'playwright'
import { serve } from './shots.mjs'

const HOME = '/es/'
const CASE = '/es/portfolio/projects/water-risk-assessment/'
const POST = '/es/blog/2026/02/11/eliminando-la-carga-manual-de-datos-desde-pdfs-con-ia-un-pipeline-productivo/'

const SECTION = `${CASE}#descripcion-general`
const MOBILE = { viewport: { width: 375, height: 800 }, hasTouch: true, isMobile: true }

const { server, base } = await serve(process.argv[2] ?? 'dist')
const browser = await ({ webkit, firefox }[process.env.BROWSER]?.launch() ?? chromium.launch({ channel: 'chrome' }))
let failures = 0
let total = 0
const scenarios = []

/** Registers a scenario. It runs in a clean browser profile, with other sites blocked and errors collected. */
const scenario = (...args) => args[0].includes(process.argv[3] ?? '') && scenarios.push(args)

async function runScenario(name, { init, allowedErrors, ...options }, run) {
  // Only Chrome knows the clipboard permissions, and Playwright cannot emulate a phone in Firefox.
  if (process.env.BROWSER) delete options.permissions
  if (process.env.BROWSER === 'firefox') delete options.isMobile
  const lines = [name]
  const check = (what, ok, detail = '') => {
    total++
    if (!ok) failures++
    lines.push(`${ok ? 'ok  ' : 'FAIL'} ${what}${ok || detail === '' ? '' : ` -> ${JSON.stringify(detail)}`}`)
  }
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...options })
  const google = []
  await context.route((url) => url.origin !== base, (route) => {
    google.push(route.request().url())
    return route.abort()
  })
  // Posts are only linked from the blog pages, so give every page a link to the sample post.
  await context.route((url) => url.origin === base && url.pathname.endsWith('/'), async (route) => {
    const response = await route.fetch()
    await route.fulfill({ response, body: (await response.text()).replace('</main>', `<a href="${POST}">post</a></main>`) })
  })
  if (init) await context.addInitScript(init)
  await context.addInitScript(() => {
    window.pushes = 0
    const push = history.pushState
    history.pushState = function (...args) {
      window.pushes++
      return push.apply(this, args)
    }
  })
  const page = await context.newPage()
  const errors = []
  const requests = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && !/ERR_FAILED/.test(m.text()) && !allowedErrors?.test(m.text()) && errors.push(m.text()))
  page.on('request', (r) => requests.push(r.url()))
  page.setDefaultTimeout(8000)
  try {
    await run({ page, context, google, requests, check })
  } catch (e) {
    check('scenario finished', false, e.message.split('\n')[0])
  }
  check('no console errors', !errors.length, errors)
  await context.close()
  console.log(`\n${lines.join('\n')}`)
}

const theme = (page) => page.evaluate(() => document.body.dataset.mdColorScheme)
const themeButton = (page) => page.locator('.md-header [data-md-component=palette] button')
/** The theme that the button shows as active. */
const checkedTheme = async (page) => (/claro/.test(await themeButton(page).getAttribute('aria-label')) ? 'slate' : 'default')
const toggle = (page) => themeButton(page).click()
const diagram = (page) => page.waitForSelector('.mermaid-custom svg', { timeout: 15000 }).then(() => true, () => false)
/** Marks the document, so a full page load can be told apart from a swap. */
const mark = (page) => page.evaluate(() => { window.mark = true })
const marked = (page) => page.evaluate(() => window.mark === true)
const arrived = (page, path) =>
  page.waitForFunction((p) => decodeURI(location.pathname) === p && document.querySelector(`.md-select__link[hreflang=es]`)?.getAttribute('href') === p, path, { timeout: 10000 })
/** Follows a link of the page; many of them live in menus that are collapsed at this width. */
async function follow(page, path) {
  await page.evaluate((p) => document.querySelector(`a[href="${p}"]`).click(), path)
  await arrived(page, path)
}

scenario('Metadata follows the page', {}, async ({ page, check }) => {
  const readHead = () => page.evaluate(() => [...document.head.querySelectorAll('title, meta[name], meta[property], link[rel=canonical], link[rel=alternate], script[type="application/ld+json"]')].map((e) => e.outerHTML).sort().join('\n'))
  const direct = {}
  for (const path of [CASE, HOME]) {
    await page.goto(base + path)
    direct[path] = await readHead()
  }
  await mark(page)
  await follow(page, CASE)
  check('same as a direct load after a swap', (await readHead()) === direct[CASE])
  await page.goBack()
  await arrived(page, HOME)
  check('same as a direct load after going back', (await readHead()) === direct[HOME])
  check('without a full load', await marked(page))
})

scenario('Choice of theme made on the original site', { init: () => localStorage.setItem('/es/.__palette', JSON.stringify({ index: 1, color: { scheme: 'default' } })) }, async ({ page, check }) => {
  await page.goto(base + HOME)
  check('is kept', (await theme(page)) === 'default' && (await checkedTheme(page)) === 'default')
  await toggle(page)
  await page.goto(base + CASE)
  check('a new choice replaces it', (await theme(page)) === 'slate')
})

scenario('Search terms and wide code', MOBILE, async ({ page, check }) => {
  await page.goto(base + POST)
  const wrong = await page.evaluate(() => [...document.querySelectorAll('.highlight code')].filter((e) => (e.scrollWidth > e.clientWidth) !== (e.tabIndex === 0)).length)
  const wide = await page.locator('.highlight code[tabindex="0"]').count()
  check('only wide code can receive the focus', wide > 0 && wrong === 0, { wide, wrong })
  await page.evaluate(() => document.querySelector('#__search').click())
  await page.fill('.md-search__input', 'docker')
  await page.keyboard.press('Escape')
  await page.evaluate(() => document.querySelector('#__search').click())
  await page.keyboard.press('Escape')
  const events = await page.evaluate(() => window.dataLayer.map((e) => [...e]).filter(([, name]) => name === 'search'))
  check('the search is reported once', events.length === 1 && events[0][2].search_term === 'docker', JSON.stringify(events))
})

scenario('Boosted navigation, theme and history', {}, async ({ page, requests, check }) => {
  const mermaidLoaded = () => requests.some((url) => /mermaid/i.test(url))
  await page.goto(base + HOME)
  check('dark theme by default', (await theme(page)) === 'slate')
  check('Mermaid is not downloaded without a diagram', !mermaidLoaded())
  await mark(page)
  await toggle(page)
  check('toggle switches to light', (await theme(page)) === 'default')
  check('choice is stored', (await page.evaluate(() => localStorage.getItem('theme'))) === 'default')

  const homeTitle = await page.title()
  await follow(page, CASE)
  check('navigation swaps instead of loading', await marked(page))
  check('title changes', (await page.title()).startsWith('Evaluación de Riesgo Hídrico'), await page.title())
  check('theme survives the swap', (await theme(page)) === 'default' && (await checkedTheme(page)) === 'default')
  check('diagram renders after a swap', await diagram(page))
  check('scrolled to the top', (await page.evaluate(() => scrollY)) === 0)
  check('one header after the swap', (await page.locator('.md-header').count()) === 1)

  await page.goBack()
  await arrived(page, HOME)
  check('back: no full load', await marked(page))
  check('back: title', (await page.title()) === homeTitle, await page.title())
  check('back: theme', (await theme(page)) === 'default' && (await checkedTheme(page)) === 'default')
  await page.goForward()
  await arrived(page, CASE)
  check('forward: diagram', await diagram(page))
  check('forward: one SVG per diagram', (await page.locator('.mermaid-custom > svg').count()) === (await page.locator('.mermaid-custom').count()))
  check('forward: theme', (await theme(page)) === 'default')
  check('body keeps boosting links', (await page.evaluate(() => document.body.getAttribute('hx-boost:inherited'))) === 'true')

  // The home page is shorter, so its position cannot be right by accident.
  await page.goBack()
  await arrived(page, HOME)
  await page.evaluate(() => scrollTo(0, 900))
  await page.waitForTimeout(500)
  await page.goForward()
  await arrived(page, CASE)
  await page.evaluate(() => scrollTo(0, 5000))
  await page.waitForTimeout(500)
  await page.goBack()
  await arrived(page, HOME)
  await page.waitForTimeout(500)
  check('back: scroll position', Math.abs((await page.evaluate(() => scrollY)) - 900) < 5, await page.evaluate(() => scrollY))

  await toggle(page)
  check('toggle works after navigating', (await theme(page)) === 'slate')
  await toggle(page)
  await page.goto(base + CASE)
  check('theme survives a full load', (await theme(page)) === 'default' && (await checkedTheme(page)) === 'default')
  check('diagram renders on a direct load', await diagram(page))
})

scenario('No flash of the wrong theme', {
  init: () => {
    localStorage.setItem('theme', 'default')
    window.schemes = []
    const sample = () => {
      if (document.body?.children.length > 1) window.schemes.push(document.body.dataset.mdColorScheme)
      if (document.readyState !== 'complete') requestAnimationFrame(sample)
    }
    requestAnimationFrame(sample)
  },
}, async ({ page, check }) => {
  await page.goto(base + CASE)
  const painted = await page.evaluate(() => [...new Set(window.schemes)])
  check('every frame uses the stored theme', painted.every((s) => s === 'default') && (await theme(page)) === 'default', painted)
})

scenario('Blocked storage', {
  init: () => Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('denied', 'SecurityError') } }),
}, async ({ page, check }) => {
  await page.goto(base + HOME)
  check('falls back to dark', (await theme(page)) === 'slate')
  await toggle(page)
  check('toggle still works', (await theme(page)) === 'default')
  await follow(page, POST)
  check('theme survives the swap', (await theme(page)) === 'default')
})

scenario('Mobile drawer', { viewport: { width: 375, height: 800 } }, async ({ page, check }) => {
  const open = () => page.evaluate(() => document.querySelector('#__drawer').checked)
  await page.goto(base + CASE)
  await page.locator('.md-header label[for=__drawer]').click()
  check('opens', await open())
  await follow(page, HOME)
  check('closes on navigation', !(await open()))
  await page.locator('.md-header label[for=__drawer]').click()
  check('opens again after navigating', await open())
  await page.evaluate(() => document.querySelector('.md-sidebar--primary .md-nav--secondary a[href^="#"]').click())
  check('closes on a section link', !(await open()))
})

scenario('Copy button', { permissions: ['clipboard-read', 'clipboard-write'] }, async ({ page, check }) => {
  const copies = async (when) => {
    const code = await page.locator('.highlight code').first().textContent()
    await page.locator('.highlight').first().hover()
    await page.locator('.highlight [data-md-type=copy]').first().click()
    await page.waitForSelector('.md-dialog--active', { timeout: 3000 })
    check(`${when}: copies the code`, (await page.evaluate(() => navigator.clipboard.readText())) === code)
    check(`${when}: confirms it`, /copiado/i.test(await page.locator('.md-dialog').textContent()), await page.locator('.md-dialog').textContent())
  }
  await page.goto(base + POST)
  await copies('direct load')
  await follow(page, HOME)
  await page.evaluate(() => navigator.clipboard.writeText(''))
  await follow(page, POST)
  await copies('after a swap')
})

/** Opens a page directly, or from another page with a swap. */
async function open(page, path, boosted) {
  await page.goto(base + (boosted ? (path === HOME ? CASE : HOME) : path))
  if (boosted) await follow(page, path)
}
const isOpen = (page, name) => page.evaluate((n) => document.querySelector(`#__${n}`).checked, name)
const focused = (page) => page.evaluate(() => { const e = document.activeElement; return e.id || e.getAttribute('aria-label') || e.className || e.tagName })
const meta = (page) => page.locator('.md-search-result__meta').textContent()
async function search(page, query) {
  await page.locator('.md-search__input').fill(query)
  await page.waitForTimeout(50)
  await page.waitForFunction(() => document.querySelector('.md-search').dataset.pending !== 'true')
}
/** Presses Tab until the selector has the focus. */
async function tabTo(page, selector, limit = 60) {
  for (let i = 0; i < limit; i++) {
    await page.keyboard.press('Tab')
    if (await page.evaluate((s) => document.activeElement.matches(s), selector)) return true
  }
  return false
}
const outlined = (page, selector) => page.evaluate((s) => getComputedStyle(document.querySelector(s)).outlineStyle !== 'none', selector)

for (const width of [375, 800]) scenario(`Search covers a ${width}px screen`, { ...MOBILE, viewport: { width, height: 800 } }, async ({ page, check }) => {
  const position = () => page.evaluate(() => Math.round(scrollY))
  const toggleSearch = () => page.evaluate(() => document.querySelector('#__search').click())
  await page.goto(base + CASE)
  await page.evaluate(() => scrollTo(0, 1500))
  await toggleSearch()
  await search(page, 'agua')
  await page.waitForTimeout(600)
  const box = await page.evaluate(() => {
    const list = document.querySelector('.md-search__scrollwrap')
    list.scrollTop = 300
    return { layout: innerWidth, zoom: visualViewport.scale, clear: Math.round(document.querySelector('.md-search [type=reset]').getBoundingClientRect().right), scrolled: list.scrollTop }
  })
  check('keeps the size of the screen', box.layout === width && box.zoom === 1 && box.clear <= width, box)
  check('the results scroll', box.scrolled > 0, box)
  await page.evaluate(() => scrollTo(0, 5000))
  check('the page behind does not', (await position()) === 0, await position())
  await toggleSearch()
  check('closing it returns to the same position', (await position()) === 1500, await position())
  await toggleSearch()
  await toggleSearch()
  await page.waitForTimeout(600)
  check('closing it at once does not lock the page', (await position()) === 1500 && !(await page.evaluate(() => document.body.hasAttribute('data-md-scrolllock'))))
  await page.click('.md-footer__link--next')
  await page.waitForFunction((path) => location.pathname !== path, CASE)
  await toggleSearch()
  await page.waitForTimeout(600)
  await page.goBack()
  await arrived(page, CASE)
  await page.waitForTimeout(600)
  check('going back closes it and unlocks the page', !(await isOpen(page, 'search')) && (await page.evaluate(() => getComputedStyle(document.body).position)) !== 'fixed' && (await position()) > 1000, await position())
})

for (const width of [375, 800]) scenario(`Leaving the search on a ${width}px screen`, { ...MOBILE, viewport: { width, height: 800 } }, async ({ page, check }) => {
  const position = () => page.evaluate(() => Math.round(scrollY))
  const openAt = async (y) => {
    await page.evaluate((top) => scrollTo(0, top), y)
    await page.evaluate(() => document.querySelector('#__search').click())
    await page.waitForTimeout(600)
  }
  await page.goto(base + CASE)
  await openAt(0)
  await search(page, 'hídrico')
  const link = page.locator(`.md-search-result__item > .md-search-result__link[href^="${CASE}#"]`).last()
  const id = decodeURIComponent((await link.getAttribute('href')).split('#')[1])
  await link.click()
  await page.waitForTimeout(800)
  const top = await page.evaluate((i) => document.getElementById(i).getBoundingClientRect().top, id)
  check('a result of the same page shows its section', top > 0 && top < 150, top)

  const end = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight - 50)
  await openAt(end)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(600)
  check('closing it near the end keeps the position', Math.abs((await position()) - end) <= 2, [await position(), end])

  await openAt(end)
  await page.goBack()
  await page.waitForTimeout(600)
  check('going back to a section closes it', !(await isOpen(page, 'search')) && !(await page.evaluate(() => location.hash)))

  await openAt(1500)
  await page.setViewportSize({ width: 1100, height: 800 })
  await page.waitForTimeout(600)
  check('a wider screen keeps the position', (await position()) === 1500, await position())
  await page.evaluate(() => scrollTo(0, 2200))
  await page.setViewportSize({ width, height: 800 })
  await page.waitForTimeout(600)
  const narrow = await page.evaluate(() => document.body.hasAttribute('data-md-scrolllock'))
  await page.keyboard.press('Escape')
  check('and a narrower one locks the page and returns to it', narrow && (await position()) > 1600, [narrow, await position()])
})

for (const [size, options] of [['desktop', {}], ['mobile', MOBILE]]) scenario(`Back to a longer page, ${size}`, options, async ({ page, check }) => {
  await page.goto(base + CASE)
  await page.evaluate(() => scrollTo(0, 4000))
  await page.waitForTimeout(200)
  await follow(page, '/es/portfolio/')
  await page.evaluate(() => scrollTo(0, 700))
  if (size === 'mobile') await page.evaluate(() => document.querySelector('#__search').click())
  await page.waitForTimeout(600)
  await page.goBack()
  await arrived(page, CASE)
  await page.waitForTimeout(300)
  check('returns to the position', Math.abs((await page.evaluate(() => scrollY)) - 4000) <= 2, await page.evaluate(() => scrollY))
  await page.goForward()
  await arrived(page, '/es/portfolio/')
  await page.waitForTimeout(300)
  check('and so does forward', Math.abs((await page.evaluate(() => scrollY)) - 700) <= 2, await page.evaluate(() => scrollY))
})

scenario('Skip link and sidebar', {}, async ({ page, check }) => {
  await page.goto(base + POST)
  check('the skip link leads to the title', await page.evaluate(() => document.querySelector('h1').id === decodeURIComponent(document.querySelector('.md-skip').hash.slice(1))))
  await page.goto(base + encodeURI('/es/blog/category/ingeniería-de-ia/'))
  check('the menu of a short page is not cropped', await page.evaluate(() => { const w = document.querySelector('.md-sidebar--primary .md-sidebar__scrollwrap'); return w.scrollHeight <= w.clientHeight }))
})

for (const [size, options] of [['desktop', {}], ['mobile', MOBILE]]) for (const boosted of [false, true]) {
  scenario(`Search, ${size}, ${boosted ? 'after a swap' : 'direct load'}`, options, async ({ page, requests, check }) => {
    const mobile = size === 'mobile'
    const loaded = () => requests.some((url) => url.includes('/pagefind/'))
    const openIt = () => page.locator(mobile ? '.md-header__button[for=__search]' : '.md-search__input').click()
    await open(page, CASE, boosted)
    check('Pagefind is not downloaded before using it', !loaded())
    for (const key of ['f', 's', '/']) {
      await page.keyboard.press(key)
      check(`"${key}" opens it with the focus in the field`, (await isOpen(page, 'search')) && (await focused(page)) === 'Búsqueda' && (await page.locator('.md-search__input').inputValue()) === '')
      await page.keyboard.press('Escape')
      check(`Escape closes it (${key})`, !(await isOpen(page, 'search')) && (await focused(page)) !== 'Búsqueda', await focused(page))
    }
    await openIt()
    check('a click opens it', (await isOpen(page, 'search')) && (await focused(page)) === 'Búsqueda')
    check('Pagefind is downloaded', loaded())
    check('starts with the placeholder', (await meta(page)) === 'Teclee para comenzar búsqueda')
    if (mobile) check('fills the screen', await page.evaluate(() => { const { width, height } = document.querySelector('.md-search__inner').getBoundingClientRect(); return width === innerWidth && height === innerHeight }))
    await search(page, 'analisis')
    const plain = await meta(page)
    check('counts the documents', /^\d+ documentos encontrados$/.test(plain), plain)
    check('announces the count', (await page.locator('.md-search-result__meta').getAttribute('role')) === 'status')
    check('highlights the match, with its accent', /^análisis/i.test(await page.locator('.md-search-result__link p mark').first().textContent()))
    check('groups the sections', (await page.locator('.md-search-result__more summary').first().textContent()).endsWith('más en esta página'))
    check('only this language', await page.evaluate(() => [...document.querySelectorAll('.md-search-result__link')].every((a) => a.pathname.startsWith('/es/'))))
    await search(page, 'análisis')
    check('accents make no difference', (await meta(page)) === plain, await meta(page))
    // Pagefind alone would answer this one with the letter "r" of the code samples.
    await search(page, 'riego')
    check('no results', (await meta(page)) === 'No se encontraron documentos' && (await page.locator('.md-search-result__item').count()) === 0)
    await page.locator('.md-search [type=reset]').click()
    await page.waitForFunction(() => document.querySelector('.md-search-result__meta').textContent.startsWith('Teclee'))
    check('reset empties the field and keeps the focus', (await page.locator('.md-search__input').inputValue()) === '' && (await focused(page)) === 'Búsqueda')

    if (mobile) await page.locator('.md-search__icon[for=__search]').click()
    else await page.mouse.click(700, 850)
    check(mobile ? 'the arrow closes it' : 'the overlay closes it', !(await isOpen(page, 'search')))

    await openIt()
    await search(page, 'agua')
    await page.keyboard.press('ArrowUp')
    check('up from the field goes to the last result', await page.evaluate(() => { const all = [...document.querySelectorAll('.md-search-result__list :is(.md-search-result__item > a, summary)')]; return document.activeElement === all.at(-1) }))
    await page.keyboard.press('ArrowDown')
    check('and down goes back to the field', (await focused(page)) === 'Búsqueda')
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('x')
    check('typing on a result returns to the field', (await page.locator('.md-search__input').inputValue()) === 'aguax')
    await search(page, 'precipitación')
    await page.keyboard.press('ArrowDown')
    let href
    for (let i = 0; i < 4 && !href?.includes('#'); i++) {
      await page.keyboard.press('ArrowDown')
      // Unfolds "# more on this page".
      if (await page.evaluate(() => document.activeElement.matches('summary'))) await page.keyboard.press('Enter')
      href = await page.evaluate(() => document.activeElement.getAttribute('href'))
    }
    check('the arrows reach the sections', href?.includes('#'), href)
    await mark(page)
    await page.keyboard.press('Enter')
    await arrived(page, decodeURI(href.split('#')[0]))
    await page.waitForTimeout(400)
    const place = await page.evaluate(() => ({ top: document.getElementById(decodeURIComponent(location.hash.slice(1)))?.getBoundingClientRect().top, hash: decodeURIComponent(location.hash) }))
    check('Enter opens the section with a swap', (await marked(page)) && !(await isOpen(page, 'search')) && `#${place.hash.slice(1)}` === `#${decodeURIComponent(href.split('#')[1])}`, place)
    check('and scrolls to it, below the header', place.top >= 40 && place.top < 200, place)
    await openIt()
    await search(page, 'python')
    const first = await page.locator('.md-search-result__link').first().getAttribute('href')
    await page.locator('.md-search__input').press('Enter')
    await arrived(page, decodeURI(first))
    check('Enter in the field opens the first result', !(await isOpen(page, 'search')))
    await page.keyboard.press('/')
    await search(page, 'agua')
    check('Tab moves to the clear button, to the results and out', (await tabTo(page, '[type=reset]', 1)) && (await tabTo(page, '.md-search-result__link', 1)) && (await tabTo(page, ':not(.md-search *)', 40)) && !(await isOpen(page, 'search')))
  })
}

scenario('Search: focus returns to where it was', {}, async ({ page, check }) => {
  await page.goto(base + CASE)
  await page.locator('.md-tabs__link').nth(1).focus()
  await page.keyboard.press('/')
  await page.keyboard.press('Escape')
  check('after Escape', await page.evaluate(() => document.activeElement === document.querySelectorAll('.md-tabs__link')[1]))
  await page.keyboard.press('/')
  await search(page, 'agua')
  await page.locator(`.md-search-result__link[href^="${CASE}#"]`).first().evaluate((a) => { window.mark = true; window.target = a.hash; a.click() })
  await page.waitForTimeout(300)
  check('a section of the same page scrolls without a request', await page.evaluate(() => window.mark && location.hash === window.target && scrollY > 100 && !document.querySelector('#__search').checked))
})

scenario('Search: slow, hostile and missing index', { allowedErrors: /pagefind|Failed to (load|fetch)/ }, async ({ page, context, check }) => {
  // Answers "slow" late, and returns a title that would run code if it were not escaped.
  const stub = `
    const page = (title) => ({ url: '/es/', meta: { title }, sub_results: [{ title, url: '/es/#x', excerpt: 'a <mark>bold</mark>', plain_excerpt: 'a bold', weighted_locations: [] }] })
    export const init = async () => {}
    export const debouncedSearch = async (query) => ({ results: [{ data: async () => {
      if (query === 'slow') await new Promise((ok) => setTimeout(ok, 600))
      return page(query === 'slow' ? 'late' : '<img src=x onerror="window.pwned=1"> & bold')
    } }] })`
  const route = (r) => r.fulfill({ contentType: 'text/javascript', body: stub })
  await context.route('**/pagefind/pagefind.js', (r) => r.abort())
  await page.goto(base + HOME)
  await page.keyboard.press('/')
  await search(page, 'agua')
  check('says that it is not available', (await meta(page)) === 'La búsqueda no está disponible', await meta(page))
  await context.unroute('**/pagefind/pagefind.js')
  await context.route('**/pagefind/pagefind.js', route)
  await page.reload()
  await page.keyboard.press('/')
  await page.locator('.md-search__input').fill('slow')
  await page.waitForTimeout(100)
  await search(page, 'fast')
  await page.waitForTimeout(800)
  const title = await page.locator('.md-search-result__item h1').textContent()
  check('a late answer is ignored', !title.includes('late') && (await meta(page)) === '1 documento encontrado', title)
  check('titles are escaped', title === '<img src=x onerror="window.pwned=1"> & bold' && !(await page.evaluate(() => window.pwned)), title)
  check('titles are highlighted', (await page.locator('.md-search-result__item h2 mark').textContent()) === 'bold')
})

scenario('Search in English', {}, async ({ page, check }) => {
  await page.goto(`${base}/en/`)
  await page.keyboard.press('/')
  await search(page, 'water')
  check('texts and results', /^\d+ matching documents$/.test(await meta(page)) && (await page.evaluate(() => [...document.querySelectorAll('.md-search-result__link')].every((a) => a.pathname.startsWith('/en/')))), await meta(page))
})

for (const boosted of [false, true]) {
  scenario(`Table of contents, ${boosted ? 'after a swap' : 'direct load'}`, {}, async ({ page, check }) => {
    const state = () => page.evaluate(() => [...document.querySelectorAll('[data-md-component=toc] a')].map((a) => (a.matches('.md-nav__link--active') ? 'A' : a.matches('.md-nav__link--passed') ? 'p' : '.')).join(''))
    for (const path of [CASE, POST]) {
      await open(page, path, boosted)
      if (path === CASE) await diagram(page)
      const size = (await state()).length
      check(`${path.slice(0, 14)}: nothing at the top`, (await state()) === '.'.repeat(size), await state())
      await page.evaluate(() => document.getElementById(decodeURIComponent(document.querySelectorAll('[data-md-component=toc] a')[3].hash.slice(1))).scrollIntoView())
      await page.waitForTimeout(150)
      await page.evaluate(() => scrollBy(0, -20))
      await page.waitForTimeout(150)
      check(`${path.slice(0, 14)}: the fourth section`, (await state()) === 'pppA'.padEnd(size, '.'), await state())
      await page.evaluate(() => scrollTo(0, document.body.scrollHeight))
      await page.waitForTimeout(150)
      check(`${path.slice(0, 14)}: the last one at the end`, (await state()) === 'A'.padStart(size, 'p'), await state())
      await page.evaluate(() => scrollTo(0, 0))
      await page.waitForTimeout(150)
      check(`${path.slice(0, 14)}: nothing again at the top`, (await state()) === '.'.repeat(size), await state())
    }
  })
}

scenario('Nothing accumulates across navigations', {
  init: () => {
    window.live = 0
    for (const target of [window, document]) {
      const { addEventListener: add, removeEventListener: remove } = target
      const seen = new Set()
      target.addEventListener = function (type, fn, o) { if (!seen.has(fn)) { seen.add(fn); window.live++ } return add.call(this, type, fn, o) }
      target.removeEventListener = function (type, fn, o) { if (seen.delete(fn)) window.live--; return remove.call(this, type, fn, o) }
    }
    for (const name of ['ResizeObserver', 'IntersectionObserver', 'MutationObserver']) window[name] = class extends window[name] { constructor(...args) { super(...args); window.live++ } }
  },
}, async ({ page, check }) => {
  await page.goto(base + HOME)
  // Playwright adds its own listeners the first time it waits.
  await arrived(page, HOME)
  await page.waitForTimeout(300)
  const before = await page.evaluate(() => window.live)
  for (let i = 0; i < 4; i++) for (const path of [POST, HOME]) await follow(page, path)
  await page.waitForTimeout(300)
  const after = await page.evaluate(() => window.live)
  check('listeners and observers on the window and the document', before === after, { before, after })
})

for (const boosted of [false, true]) {
  scenario(`Keyboard on mobile, ${boosted ? 'after a swap' : 'direct load'}`, MOBILE, async ({ page, check }) => {
    await open(page, CASE, boosted)
    const inDrawer = () => page.evaluate(() => !!document.activeElement.closest('.md-sidebar--primary'))
    let leaked = false
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press('Tab')
      leaked ||= await inDrawer()
    }
    check('the closed drawer cannot be reached', !leaked)
    await page.evaluate(() => { document.activeElement.blur(); document.querySelector('#__drawer').focus() })
    await page.keyboard.press('Space')
    check('Space opens the drawer', await isOpen(page, 'drawer'))
    let inside = await inDrawer()
    let covered = false
    check('and moves the focus into it', inside, await focused(page))
    check('to the control of the visible panel', await page.evaluate(() => getComputedStyle([...document.querySelectorAll('.md-nav__toggle:checked ~ .md-nav > .md-nav__title')].at(-1)).outlineStyle !== 'none'))
    await page.waitForTimeout(350)
    for (let i = 0; i < 8; i++) {
      await page.keyboard.press('Tab')
      inside &&= await page.evaluate(() => document.activeElement === document.body || document.activeElement.id === '__drawer' || !!document.activeElement.closest('.md-sidebar--primary'))
      covered ||= await page.evaluate(() => {
        const link = document.activeElement
        const { x, y, height } = link.getBoundingClientRect()
        const top = link.matches('.md-sidebar--primary a') && document.elementFromPoint(x + 20, y + height / 2)
        return !!top && !link.contains(top)
      })
    }
    check('nothing focused is covered by another panel', !covered)
    check('Tab does not leave it', inside, await focused(page))
    await page.keyboard.press('Escape')
    check('Escape closes it and returns to its control', !(await isOpen(page, 'drawer')) && (await focused(page)) === '__drawer', await focused(page))
    check('with a visible focus', await outlined(page, '.md-header__button[for=__drawer]'))
    await page.keyboard.press('Enter')
    check('Enter works too', await isOpen(page, 'drawer'))
    const panel = page.locator('.md-nav__item--active > .md-nav__toggle').first()
    await panel.focus()
    await page.keyboard.press('Space')
    await page.waitForTimeout(350)
    check('Space closes a panel of the drawer', await page.evaluate(() => getComputedStyle(document.querySelector('.md-nav__item--active > .md-nav')).visibility === 'hidden'))
    check('and shows the focus on its entry', await outlined(page, '.md-nav__item--active > .md-nav__link'))
    await page.keyboard.press('Space')
    check('and opens it again', await page.evaluate(() => getComputedStyle(document.querySelector('.md-nav__item--active > .md-nav')).visibility === 'visible'))
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.waitForTimeout(200)
    check('a wider window closes it and frees the page', !(await isOpen(page, 'drawer')) && !(await page.locator('[inert]').count()))
    await page.setViewportSize(MOBILE.viewport)
    await page.locator('#__search').focus()
    await page.keyboard.press('Space')
    check('the search opens with the keyboard', (await isOpen(page, 'search')) && (await focused(page)) === 'Búsqueda')
    await page.keyboard.press('Escape')
    check('and Escape returns to its control', !(await isOpen(page, 'search')) && (await focused(page)) === '__search', await focused(page))
  })

  scenario(`Keyboard on desktop, ${boosted ? 'after a swap' : 'direct load'}`, { permissions: ['clipboard-read', 'clipboard-write'] }, async ({ page, check }) => {
    await open(page, POST, boosted)
    await page.keyboard.press('Tab')
    check('starts at the skip link', (await focused(page)) === 'md-skip', await focused(page))
    check('reaches the theme button', await tabTo(page, '[data-md-component=palette] button', 10))
    check('with a visible focus', await outlined(page, '[data-md-component=palette] button'))
    await page.keyboard.press('Enter')
    const light = await theme(page)
    await page.keyboard.press('Space')
    check('Enter and Space change the theme', light === 'default' && (await theme(page)) === 'slate')
    check('and its name', (await focused(page)) === 'Cambiar a modo claro', await focused(page))
    check('reaches the language menu', await tabTo(page, '.md-select button', 1))
    await page.keyboard.press('Tab')
    await page.waitForTimeout(300)
    check('and its links, visible', await page.evaluate(() => document.activeElement.matches('.md-select__link') && getComputedStyle(document.querySelector('.md-select__inner')).opacity === '1'))
    await page.keyboard.press('Escape')
    await page.waitForTimeout(900)
    check('Escape closes the language menu', await page.evaluate(() => getComputedStyle(document.querySelector('.md-select__inner')).opacity === '0'))
    await page.locator('.md-code__button').first().focus()
    await page.keyboard.press('Enter')
    check('copies with Enter', await page.waitForSelector('.md-dialog--active').then(() => true, () => false))
    const unnamed = await page.evaluate(() => [...document.querySelectorAll('button, a[href], input')].filter((e) => !(e.getAttribute('aria-label') || e.title || e.textContent.trim() || e.labels?.[0]?.textContent.trim() || e.querySelector('img[alt]:not([alt=""])'))).map((e) => e.outerHTML.slice(0, 80)))
    check('every control has a name', !unnamed.length, unnamed)
  })
}

scenario('Links that belong to the browser', {}, async ({ page, context, requests, check }) => {
  const add = (href, extra = '') => page.evaluate(([h, x]) => document.querySelector('.md-content__inner').insertAdjacentHTML('afterbegin', `<a class="added" href="${h}" ${x} style="display:block">added</a>`), [href, extra])
  await page.goto(base + HOME)
  await mark(page)
  const link = page.locator('.md-tabs__link').nth(1)
  for (const [name, options] of [['cmd', { modifiers: ['Meta'] }], ['shift', { modifiers: ['Shift'] }], ['middle button', { button: 'middle' }]]) {
    const [popup] = await Promise.all([context.waitForEvent('page', { timeout: 3000 }).catch(() => null), link.click(options)])
    check(`${name}: opens another tab and stays here`, !!popup && page.url() === base + HOME && (await marked(page)))
    await popup?.close()
  }
  await page.goto(base + HOME)
  await mark(page)
  // htmx has not processed these links, so they are added before a swap processes the page again.
  await context.route('**/file.pdf', (r) => r.fulfill({ contentType: 'application/octet-stream', headers: { 'content-disposition': 'attachment' }, body: 'x' }))
  await context.route(`**${CASE}`, async (r) => {
    const body = await (await r.fetch()).text()
    await r.fulfill({ contentType: 'text/html', body: body.replace('<article class="md-content', '<a class="file" href="/file.pdf">f</a><a class="out" href="https://example.com/x/">e</a><a class="self" href="' + CASE + '">s</a><a class="own" href="' + CASE + '#el-desafio">o</a>$&') })
  })
  await follow(page, CASE)
  const [download] = await Promise.all([page.waitForEvent('download', { timeout: 3000 }).catch(() => null), page.locator('.file').click()])
  check('a file is downloaded, not swapped in', !!download && (await marked(page)) && (await page.locator('.md-header').count()) === 1)
  const count = requests.filter((url) => decodeURI(url).endsWith(CASE)).length
  await page.locator('.own').click()
  await page.waitForTimeout(200)
  check('a full address of a section of this page only scrolls', (await marked(page)) && (await page.evaluate(() => scrollY > 100)) && requests.filter((url) => decodeURI(url).endsWith(CASE)).length === count)
  const entries = await page.evaluate(() => navigation.entries().length)
  await page.evaluate(() => history.back())
  await page.waitForTimeout(300)
  check('back from a section stays in the page', (await marked(page)) && !(await page.evaluate(() => location.hash)))
  await page.locator('.self').click()
  await page.waitForTimeout(500)
  check('a link to the current page adds no history entry', (await page.evaluate(() => navigation.entries().length)) <= entries)
  const out = page.waitForRequest('https://example.com/x/', { timeout: 3000 }).then(() => true, () => false)
  await page.locator('.out').click()
  check('an external link leaves the site', await out)
})

scenario('Sections and history', {}, async ({ page, check }) => {
  await page.goto(base + CASE)
  await mark(page)
  await page.evaluate(() => document.querySelectorAll('[data-md-component=toc] a')[2].click())
  await page.waitForTimeout(200)
  const y = await page.evaluate(() => scrollY)
  check('a section link scrolls', y > 200 && (await marked(page)))
  check('the section stays below the header', await page.evaluate(() => { const { top } = document.querySelector(':target').getBoundingClientRect(); return top >= 40 && top < 200 }))
  await follow(page, HOME)
  // The entry before the section one was created by the browser, without the state that htmx looks for.
  await page.evaluate(() => history.go(-2))
  await arrived(page, CASE)
  check('back two entries restores the page', await page.evaluate(() => document.title.startsWith('Evaluación') && !location.hash))
  await page.evaluate(() => history.go(1))
  await page.waitForTimeout(400)
  check('forward returns to the section', Math.abs((await page.evaluate(() => scrollY)) - y) < 5)
  await page.goto(base + HOME)
  await mark(page)
  await page.evaluate((h) => { const a = document.querySelector('main > a'); a.href = h; a.click() }, SECTION)
  await arrived(page, CASE)
  await page.waitForTimeout(300)
  const place = await page.evaluate(() => ({ hash: decodeURIComponent(location.hash), top: document.getElementById('descripcion-general').getBoundingClientRect().top }))
  check('a section with an accent of another page', (await marked(page)) && place.hash === '#descripcion-general' && place.top >= 40 && place.top < 200, place)
})

scenario('Slow, failed and missing pages', { allowedErrors: /404|Failed to load|htmx:error: Failed to fetch/ }, async ({ page, context, check }) => {
  const delays = {}
  await context.route(`${base}/es/portfolio/**`, async (r) => {
    const { pathname } = new URL(r.request().url())
    await new Promise((ok) => setTimeout(ok, delays[pathname] ?? 0))
    await r.fallback()
  })
  const click = (path) => page.evaluate((p) => document.querySelector(`a[href="${p}"]`).click(), path)
  const OTHER = '/es/portfolio/projects/osrm-distance-matrices/'
  const shows = async (path) => page.evaluate((p) => decodeURI(location.pathname) === p && document.querySelector('.md-select__link[hreflang=es]').getAttribute('href') === p, path)
  await page.goto(base + HOME)
  await mark(page)
  delays['/es/portfolio/'] = 700
  delays[OTHER] = 350
  await click('/es/portfolio/')
  await click(OTHER)
  await click(CASE)
  await page.waitForTimeout(1000)
  check('the last of three quick clicks wins', (await shows(CASE)) && (await marked(page)), page.url())
  check('and adds one history entry', (await page.evaluate(() => navigation.entries().length)) <= 3)
  // "Back" to a slow page, and then a click before it arrives.
  delays['/es/portfolio/'] = 0
  await follow(page, '/es/portfolio/')
  await follow(page, HOME)
  delays['/es/portfolio/'] = 700
  await page.evaluate(() => history.back())
  await page.waitForTimeout(100)
  await click(CASE)
  await page.waitForTimeout(1000)
  check('a click after a slow "back" wins', await shows(CASE), page.url())
  await click('/es/portfolio/')
  await page.waitForTimeout(100)
  await page.evaluate(() => history.back())
  await page.waitForTimeout(1200)
  check('a "back" after a slow click wins', (await page.evaluate(() => location.pathname)) === '/es/portfolio/' && (await shows('/es/portfolio/')), page.url())
  check('all of it without a full load', await marked(page))
  delays['/es/portfolio/'] = 0

  let fail = true
  await context.route(`${base}${OTHER}`, (r) => (fail ? ((fail = false), r.abort()) : r.fallback()))
  await click(OTHER)
  await page.waitForFunction(() => !window.mark)
  await arrived(page, OTHER)
  check('a failed request ends in a full load of the link', await shows(OTHER))

  await context.route('**/no-existe/', async (r) => {
    const body = await (await context.request.get(`${base}/404.html`)).text()
    await r.fulfill({ status: 404, contentType: 'text/html', body })
  })
  await context.route('**/redirect/', (r) => r.fulfill({ contentType: 'text/html', body: `<!doctype html><title>Redirecting</title><meta http-equiv="refresh" content="0;url=${CASE}">` }))
  for (const [lang, swapped] of [['es', true], ['en', false]]) {
    await page.goto(`${base}/${lang}/`)
    await mark(page)
    await page.evaluate(() => { const a = document.querySelector('.md-tabs__link'); a.href = '/no-existe/'; a.click() })
    await page.waitForFunction(() => location.pathname === '/no-existe/')
    await page.waitForTimeout(400)
    const state = await page.evaluate(() => ({ header: document.querySelectorAll('.md-header').length, lang: document.documentElement.lang, title: document.title }))
    check(`missing page from /${lang}/: 404 page in its own language`, state.header === 1 && state.lang === 'es' && /404/.test(state.title) && (await marked(page)) === swapped, state)
  }
  await page.goto(base + HOME)
  await page.evaluate(() => { const a = document.querySelector('.md-tabs__link'); a.href = '/redirect/'; a.click() })
  await arrived(page, CASE)
  check('a link to a redirect ends in its target', await shows(CASE))
})

scenario('Diagrams that fail', {}, async ({ page, context, check }) => {
  await context.route(`**${CASE}`, async (r) => {
    const body = await (await r.fetch()).text()
    await r.fulfill({ contentType: 'text/html', body: body.replace('<pre class="mermaid-custom">', '<pre class="mermaid-custom">not a diagram</pre>$&') })
  })
  await page.goto(base + CASE)
  check('the others still render', await diagram(page))
  check('the wrong one stays as text', (await page.locator('.mermaid-custom').first().textContent()) === 'not a diagram' && !(await page.locator('body > [id^=dmermaid], body > svg').count()))
  check('original colours', /#D8FF85/i.test(await page.locator('.mermaid-custom svg style').first().textContent()))
  // Leaves while Mermaid is still downloading.
  await context.route(/mermaid/i, async (r) => { await new Promise((ok) => setTimeout(ok, 500)); await r.continue() })
  await page.goto(base + HOME)
  await follow(page, CASE)
  await follow(page, HOME)
  await page.waitForTimeout(1200)
  check('leaving during the download', !(await page.locator('svg[id^=mermaid]').count()))
})

scenario('Mermaid cannot be downloaded', { allowedErrors: /Failed to (load|fetch)/ }, async ({ page, context, check }) => {
  await context.route(/mermaid/i, (r) => r.abort())
  await page.goto(base + CASE)
  await page.waitForTimeout(500)
  check('the source stays readable', (await page.locator('.mermaid-custom').first().textContent()).length > 20)
  await follow(page, HOME)
  check('and the site keeps working', (await page.locator('.md-header').count()) === 1)
})

for (const [size, options] of [['desktop', {}], ['mobile', MOBILE]]) {
  scenario(`Without JavaScript, ${size}`, { ...options, javaScriptEnabled: false }, async ({ page, check }) => {
    await page.goto(base + POST)
    check('shows the content', await page.locator('.md-content h1').isVisible())
    check('hides what needs JavaScript', !(await page.locator('.md-search').isVisible()) && !(await page.locator('[data-md-component=palette]').isVisible()) && !(await page.locator('.md-code__nav').first().isVisible()))
    if (size === 'mobile') {
      await page.goto(base + CASE)
      await page.locator('.md-header label[for=__drawer]').click()
      await page.locator('.md-sidebar--primary .md-nav__title:visible').last().waitFor()
      check('the drawer opens', await page.locator('.md-sidebar--primary').isVisible())
    } else {
      await page.locator('.md-tabs__link').nth(1).click()
      await page.waitForURL('**/es/portfolio/')
      check('links work', await page.locator('.md-content h1').isVisible())
    }
  })
}

scenario('Language links', {}, async ({ page, check }) => {
  await page.goto(base + CASE)
  await mark(page)
  await Promise.all([page.waitForEvent('load'), page.evaluate(() => document.querySelector('.md-select__link[hreflang=en]').click())])
  check('do a full page load', !(await marked(page)) && (await page.evaluate(() => document.documentElement.lang)) === 'en')
})

scenario('Analytics', {}, async ({ page, google, check }) => {
  const layer = () => page.evaluate(() => ({ calls: window.dataLayer.filter((e) => e[0] && e[0] !== 'js').map((e) => [e[0], e[1]]), pushes: window.pushes }))
  await page.goto(base + HOME)
  let { calls, pushes } = await layer()
  check('full load: one config, which counts the page', calls.length === 1 && calls[0][0] === 'config' && pushes === 0, { calls, pushes })
  await follow(page, CASE)
  await follow(page, POST)
  ;({ calls, pushes } = await layer())
  // gtag.js counts one page view per history entry, so any explicit event here would be a duplicate.
  check('two navigations: two history entries and no extra calls', calls.length === 1 && pushes === 2, { calls, pushes })
  check('gtag.js requested once, nothing else', google.length === 1 && google[0].includes('/gtag/js?id=G-'), google)
})

await Promise.all(Array.from({ length: 5 }, async () => {
  for (let next; (next = scenarios.shift()); ) await runScenario(...next)
}))
await browser.close()
server.close()
console.log(`\n== ${total} checks, ${failures} failures`)
process.exit(failures ? 1 : 0)
