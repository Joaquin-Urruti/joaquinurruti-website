const id = 'G-2HNC7Z0EDD'
const w = window as Window & { dataLayer?: unknown[] }

/** Does nothing in development. */
export const gtag: (...args: unknown[]) => void = function () {
  // gtag.js only accepts Arguments objects.
  if (import.meta.env.PROD) (w.dataLayer ??= []).push(arguments)
}

// One "config" per full load. The property has "page changes based on browser history events" enabled,
// so gtag.js already counts each htmx navigation; sending a page view here would count it twice.
export function startAnalytics() {
  if (!import.meta.env.PROD) return
  gtag('js', new Date())
  gtag('config', id)
  const script = document.createElement('script')
  script.async = true
  script.src = `https://www.googletagmanager.com/gtag/js?id=${id}`
  document.head.append(script)
}
