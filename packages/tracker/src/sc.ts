/**
 * The tracker. Vanilla TypeScript, no dependencies, under 2 KB gzipped.
 *
 * Privacy (docs/PRIVACY.md): no cookies, no localStorage, no sessionStorage,
 * no fingerprinting. It sends the page path (query kept for utm_* only on the
 * server, fragment never leaves the browser), the referrer of the first page
 * view, an event name for custom events, and one bit: whether the browser says
 * it is automated (`navigator.webdriver`). The server derives everything else.
 *
 * Custom events: `window.node101Analytics.track(name)`. A second `data`
 * argument is accepted so call sites do not break later, but it is never sent
 * (Q2 default: names only).
 */
const d = document
const n = navigator
const script =
  d.currentScript ??
  d.querySelector<HTMLScriptElement>('script[data-site][src*="/sc.js"]')
const site = script?.getAttribute('data-site')

if (script && site) {
  // Same origin as the script by default; data-api points at a first-party proxy.
  const endpoint =
    script.getAttribute('data-api') ??
    `${new URL((script as HTMLScriptElement).src).origin}/e`
  let last = ''

  const send = (payload: Record<string, unknown>): void => {
    try {
      const body = JSON.stringify({
        site,
        url: location.pathname + location.search,
        ...(n.webdriver ? { automated: true } : {}),
        ...payload,
      })
      if ('sendBeacon' in n && n.sendBeacon(endpoint, body)) return
      void fetch(endpoint, {
        method: 'POST',
        body,
        keepalive: true,
        credentials: 'omit',
      }).catch(() => undefined)
    } catch {
      // Analytics must never break the host page.
    }
  }

  const view = (referrer?: string): void => {
    const url = location.pathname + location.search
    if (url === last) return
    last = url
    send({ type: 'pageview', ...(referrer ? { referrer } : {}) })
  }

  // Single-page apps change the URL without a page load.
  const push = history.pushState
  history.pushState = function (...args: Parameters<typeof push>) {
    push.apply(this, args)
    view()
  }
  addEventListener('popstate', () => view())

  Object.assign(window, {
    node101Analytics: {
      track: (name: string, _data?: unknown): void =>
        send({ type: 'event', name }),
    },
  })

  // A prerendered page counts only once the visitor actually sees it.
  // 'prerender' is missing from the DOM typings but real in Chrome.
  if ((d.visibilityState as string) === 'prerender') {
    d.addEventListener('visibilitychange', () => view(d.referrer), {
      once: true,
    })
  } else {
    view(d.referrer)
  }
}
