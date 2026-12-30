// Count the page views that the real gtag.js would send. Hits are intercepted and never leave the machine.
// Usage: node verify/analytics.mjs <root>
import { chromium } from 'playwright'
import { serve } from './shots.mjs'

const { server, base } = await serve(process.argv[2] ?? 'dist')
const browser = await chromium.launch({ channel: 'chrome' })
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage()
let views = []
await page.route(/google-analytics\.com|analytics\.google\.com|doubleclick\.net|\/g\/collect/, (route) => {
  const request = route.request()
  for (const line of [request.url().split('?')[1] ?? '', ...(request.postData() ?? '').split('\n')]) {
    const hit = new URLSearchParams(line)
    if (hit.get('en') === 'page_view') views.push(new URL(hit.get('dl') ?? new URLSearchParams(request.url().split('?')[1]).get('dl')).pathname)
  }
  return route.fulfill({ status: 204 })
})
let failures = 0
const step = async (name, action, expected) => {
  views = []
  await action()
  await page.waitForTimeout(6500) // gtag.js batches hits for up to five seconds.
  const ok = views.length === expected
  failures += !ok
  console.log(ok ? 'ok  ' : 'FAIL', name, `expected ${expected}, got ${views.length}`, views.map(decodeURI))
}
await step('full load', () => page.goto(base + '/es/'), 1)
await step('boosted navigation', () => page.click('.md-tabs a[href="/es/portfolio/"]'), 1)
await step('section link', async () => { await page.goBack(); await page.waitForTimeout(6500); views = []; await page.click('[data-md-component=toc] a') }, 0)
await step('back to the start of the page', () => page.goBack(), 0)
await step('forward to the section, then another page', async () => { await page.goForward(); await page.click('.md-tabs a[href="/es/blog/"]') }, 1)
await step('back', () => page.goBack(), 1)
await browser.close()
server.close()
process.exit(failures ? 1 : 0)
