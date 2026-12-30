// Capture screenshots and layout metrics of a built site.
// Usage: node verify/shots.mjs <root> <label> [--only home,case] [--lang es]
// Then:  node verify/shots.mjs --diff <labelA> <labelB>
import http from 'node:http'
import fs from 'node:fs/promises'
import path from 'node:path'
import { chromium } from 'playwright'

const OUT = new URL('./out/', import.meta.url).pathname
const POST = {
  es: 'blog/2026/02/11/eliminando-la-carga-manual-de-datos-desde-pdfs-con-ia-un-pipeline-productivo/',
  en: 'blog/2026/02/11/eliminating-manual-data-entry-from-pdfs-with-ai-a-production-pipeline/',
}
const TYPES = {
  home: () => '',
  portfolio: () => 'portfolio/',
  case: () => 'portfolio/projects/water-risk-assessment/',
  blog: () => 'blog/',
  post: (l) => POST[l],
  category: () => 'blog/category/python/',
  404: () => null,
}
const WIDTHS = [375, 768, 1440]
const THEMES = ['slate', 'default']
const BOXES = [
  '.md-header', '.md-header__title', '.md-tabs', '.md-sidebar--primary', '.md-content__inner', '.md-content h1',
  '.md-content h2', '.md-content img', '.md-content table', '.md-content pre', '.mermaid-custom', '.admonition',
  '.grid.cards > ul > li', '.md-button', '.md-footer', '.md-post', '.md-sidebar--post',
]
const MIME = {
  html: 'text/html; charset=utf-8', css: 'text/css', js: 'text/javascript', mjs: 'text/javascript', svg: 'image/svg+xml',
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', avif: 'image/avif', json: 'application/json',
  woff2: 'font/woff2', wasm: 'application/wasm', xml: 'text/xml',
}

// Static server with GitHub Pages semantics: directory index and root 404.html.
export function serve(root, port = 0) {
  const server = http.createServer(async (req, res) => {
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname)
    const send = (code, file, body) =>
      res.writeHead(code, { 'content-type': MIME[path.extname(file).slice(1)] ?? 'application/octet-stream' }).end(body)
    for (const form of ['NFC', 'NFD']) {
      const file = path.join(root, url.normalize(form), url.endsWith('/') ? 'index.html' : '')
      if (!path.resolve(file).startsWith(path.resolve(root))) break
      const body = await fs.readFile(file).catch(() => null)
      if (body) return send(200, file, body)
    }
    if (!url.endsWith('/') && (await fs.stat(path.join(root, url)).catch(() => null))?.isDirectory())
      return res.writeHead(301, { location: encodeURI(url + '/') }).end()
    send(404, '404.html', await fs.readFile(path.join(root, '404.html')).catch(() => 'not found'))
  })
  return new Promise((ok) => server.listen(port, '127.0.0.1', () => ok({ server, base: `http://127.0.0.1:${server.address().port}` })))
}

async function capture(root, label, only, langs) {
  const { server, base } = await serve(root)
  const browser = await chromium.launch({ channel: 'chrome' })
  await fs.mkdir(path.join(OUT, label), { recursive: true })
  const jobs = []
  for (const lang of langs) for (const type of only) for (const width of WIDTHS) for (const theme of THEMES) jobs.push({ lang, type, width, theme })
  const metrics = {}
  const worker = async () => {
    for (let job; (job = jobs.shift()); ) {
      const { lang, type, width, theme } = job
      const name = `${type}-${lang}-${width}-${theme}`
      const page = await browser.newPage({ viewport: { width, height: 900 } })
      const errors = []
      page.on('pageerror', (e) => errors.push(e.message))
      page.on('console', (m) => m.type() === 'error' && !(type === '404' && /404/.test(m.text())) && errors.push(m.text()))
      await page.route(/googletagmanager|google-analytics/, (r) => r.abort())
      const rel = TYPES[type](lang)
      await page.goto(base + (rel === null ? '/no-existe' : `/${lang}/${rel}`), { waitUntil: 'load' })
      await page.evaluate(async (scheme) => {
        document.body.setAttribute('data-md-color-scheme', scheme)
        document.querySelectorAll('img[loading=lazy]').forEach((i) => (i.loading = 'eager'))
        await document.fonts.ready
        await Promise.all([...document.images].map((i) => i.decode().catch(() => {})))
      }, theme)
      if (await page.locator('.mermaid-custom').count()) await page.waitForSelector('.mermaid-custom svg', { timeout: 15000 }).catch(() => errors.push('mermaid did not render'))
      await page.waitForTimeout(300)
      // Colour transitions started by the theme change can outlast the pause on a busy machine.
      await page.evaluate(() => Promise.allSettled(document.getAnimations().filter((a) => a instanceof CSSTransition).map((a) => a.finished)))
      metrics[name] = await page.evaluate((sel) => {
        const box = (e) => { const r = e.getBoundingClientRect(); return [r.x, r.y + scrollY, r.width, r.height].map(Math.round) }
        // Astro publishes self-hosted fonts as "<name>-<16 hex digits>".
        const font = (s) => s.fontFamily.split(',')[0].replaceAll('"', '').replace(/-[0-9a-f]{16}$/, '')
        const style = (e) => { const s = getComputedStyle(e); return [s.color, s.backgroundColor, font(s), s.fontSize, s.fontWeight].join(' ') }
        const visible = (e) => e.getClientRects().length > 0
        return {
          height: document.documentElement.scrollHeight,
          overflow: document.documentElement.scrollWidth - innerWidth,
          boxes: Object.fromEntries(sel.map((s) => [s, [...document.querySelectorAll(s)].filter(visible).map((e) => ({ box: box(e), style: style(e) }))])),
        }
      }, BOXES)
      metrics[name].errors = errors.filter((e) => !/ERR_FAILED/.test(e))
      await page.screenshot({ path: path.join(OUT, label, name + '.png'), fullPage: true })
      await page.close()
    }
  }
  await Promise.all(Array.from({ length: 6 }, worker))
  const file = path.join(OUT, label, 'metrics.json')
  const previous = JSON.parse(await fs.readFile(file, 'utf8').catch(() => '{}'))
  await fs.writeFile(file, JSON.stringify({ ...previous, ...metrics }, null, 1))
  await browser.close()
  server.close()
  console.log(`${Object.keys(metrics).length} captures in ${path.join(OUT, label)}`)
}

async function diff(a, b, tolerance = 4) {
  const [A, B] = await Promise.all([a, b].map(async (l) => JSON.parse(await fs.readFile(path.join(OUT, l, 'metrics.json')))))
  let bad = 0
  const report = (...x) => (bad++, console.log(...x))
  for (const name of Object.keys(B).sort()) {
    const [p, q] = [A[name], B[name]]
    if (!p) continue
    if (Math.abs(p.height - q.height) > 20) report(`${name}: height ${p.height} -> ${q.height}`)
    if (q.overflow > Math.max(0, p.overflow)) report(`${name}: horizontal overflow ${q.overflow}px`)
    if (q.errors.length) report(`${name}: console`, q.errors.slice(0, 3))
    for (const s of BOXES) {
      const [x, y] = [p.boxes[s], q.boxes[s]]
      if (x.length !== y.length) { report(`${name} ${s}: count ${x.length} -> ${y.length}`); continue }
      // Vertical position is ignored: one early shift would flag everything below it.
      const i = x.findIndex((e, k) => [0, 2, 3].some((d) => Math.abs(e.box[d] - y[k].box[d]) > tolerance))
      if (i >= 0) report(`${name} ${s}[${i}]: box ${x[i].box} -> ${y[i].box}`)
      const j = x.findIndex((e, k) => e.style !== y[k].style)
      if (j >= 0) report(`${name} ${s}[${j}]: style ${x[j].style} -> ${y[j].style}`)
    }
  }
  console.log(`== ${bad} layout differences`)
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const args = process.argv.slice(2)
  const opt = (n, d) => (args.includes(n) ? args.splice(args.indexOf(n), 2)[1].split(',') : d)
  if (args[0] === '--diff') await diff(args[1], args[2])
  else {
    const only = opt('--only', Object.keys(TYPES))
    const langs = opt('--lang', ['es', 'en'])
    await capture(args[0], args[1], only, langs)
  }
}
