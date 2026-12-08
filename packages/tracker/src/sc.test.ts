import { JSDOM } from 'jsdom'
import { fileURLToPath } from 'node:url'
import { beforeAll, describe, expect, it } from 'vitest'
import { MAX_GZIP_BYTES, bundleTracker } from '../scripts/lib.ts'

const entry = fileURLToPath(new URL('./sc.ts', import.meta.url))
let code = ''
let gzipBytes = 0

beforeAll(async () => {
  const bundle = await bundleTracker(entry)
  code = bundle.code
  gzipBytes = bundle.gzipBytes
})

interface Sent {
  endpoint: string
  body: Record<string, unknown>
}

interface Page {
  window: JSDOM['window']
  sent: Sent[]
}

/** Load the built tracker into a fresh jsdom page and record what it sends. */
function load(
  opts: {
    url?: string
    referrer?: string
    webdriver?: boolean
    attrs?: string
    beacon?: boolean
  } = {},
): Page {
  const dom = new JSDOM(
    `<!doctype html><body><script defer src="https://t.example/v/1.0.0/sc.js" data-site="st_abc123" ${opts.attrs ?? ''}></script></body>`,
    {
      url: opts.url ?? 'https://shop.example/start?utm_source=news',
      ...(opts.referrer ? { referrer: opts.referrer } : {}),
      runScripts: 'outside-only',
      // jsdom otherwise reports visibilityState "prerender".
      pretendToBeVisual: true,
    },
  )
  const { window } = dom
  const sent: Sent[] = []
  const record = (endpoint: string, body: string) =>
    sent.push({
      endpoint,
      body: JSON.parse(body) as Record<string, unknown>,
    })
  if (opts.beacon !== false) {
    Object.defineProperty(window.navigator, 'sendBeacon', {
      value: (endpoint: string, body: string) => {
        record(endpoint, body)
        return true
      },
      configurable: true,
    })
  } else {
    Object.defineProperty(window, 'fetch', {
      value: (endpoint: string, init: { body: string }) => {
        record(endpoint, init.body)
        return Promise.resolve(new Response(null, { status: 202 }))
      },
      configurable: true,
    })
  }
  if (opts.webdriver) {
    Object.defineProperty(window.navigator, 'webdriver', { value: true })
  }
  window.eval(code)
  return { window, sent }
}

describe('build', () => {
  it('stays under the size limit', () => {
    expect(gzipBytes).toBeGreaterThan(0)
    expect(gzipBytes).toBeLessThanOrEqual(MAX_GZIP_BYTES)
  })

  it('never touches browser storage', () => {
    for (const forbidden of [
      'cookie',
      'localStorage',
      'sessionStorage',
      'indexedDB',
      'canvas',
      'screen.',
    ]) {
      expect(code, forbidden).not.toContain(forbidden)
    }
  })
})

describe('page view', () => {
  it('sends the path and query, never the fragment or the full URL', () => {
    const { sent } = load({
      url: 'https://shop.example/pay/receipt?utm_source=news#token=secret',
    })
    expect(sent).toHaveLength(1)
    expect(sent[0]?.endpoint).toBe('https://t.example/e')
    expect(sent[0]?.body).toEqual({
      site: 'st_abc123',
      type: 'pageview',
      url: '/pay/receipt?utm_source=news',
    })
  })

  it('includes the referrer of the first page view only', () => {
    const { window, sent } = load({ referrer: 'https://news.example/post' })
    expect(sent[0]?.body.referrer).toBe('https://news.example/post')
    window.history.pushState({}, '', '/next')
    expect(sent[1]?.body.referrer).toBeUndefined()
  })

  it('reports the automation bit only when the browser says so', () => {
    expect(load().sent[0]?.body.automated).toBeUndefined()
    expect(load({ webdriver: true }).sent[0]?.body.automated).toBe(true)
  })

  it('uses data-api when given', () => {
    const { sent } = load({ attrs: 'data-api="https://proxy.example/x"' })
    expect(sent[0]?.endpoint).toBe('https://proxy.example/x')
  })

  it('falls back to fetch when sendBeacon is missing', () => {
    const { sent } = load({ beacon: false })
    expect(sent).toHaveLength(1)
    expect(sent[0]?.body.type).toBe('pageview')
  })

  it('does nothing without a site key', () => {
    const dom = new JSDOM('<!doctype html><body></body>', {
      url: 'https://shop.example/',
      runScripts: 'outside-only',
    })
    dom.window.eval(code)
    expect(
      (dom.window as unknown as Record<string, unknown>).node101Analytics,
    ).toBeUndefined()
  })
})

describe('single-page navigation', () => {
  it('counts pushState and back/forward, once per URL', () => {
    const { window, sent } = load({ url: 'https://shop.example/' })
    window.history.pushState({}, '', '/a')
    window.history.pushState({}, '', '/a') // same URL again: ignored
    window.history.replaceState({}, '', '/b') // not a navigation: ignored
    expect(sent.map((s) => s.body.url)).toEqual(['/', '/a'])
    window.history.pushState({}, '', '/c?x=1')
    expect(sent.at(-1)?.body.url).toBe('/c?x=1')
    window.dispatchEvent(new window.PopStateEvent('popstate'))
    expect(sent.at(-1)?.body.url).toBe('/c?x=1') // unchanged URL
    window.history.replaceState({}, '', '/a')
    window.dispatchEvent(new window.PopStateEvent('popstate'))
    expect(sent.at(-1)?.body.url).toBe('/a')
  })
})

describe('prerender', () => {
  it('waits until the page is visible', () => {
    const dom = new JSDOM(
      '<!doctype html><body><script src="https://t.example/v/1.0.0/sc.js" data-site="st_abc123"></script></body>',
      { url: 'https://shop.example/', runScripts: 'outside-only' },
    )
    const sent: unknown[] = []
    Object.defineProperty(dom.window.navigator, 'sendBeacon', {
      value: (_e: string, body: string) => sent.push(JSON.parse(body)),
    })
    expect(dom.window.document.visibilityState).toBe('prerender')
    dom.window.eval(code)
    expect(sent).toHaveLength(0)
    dom.window.document.dispatchEvent(new dom.window.Event('visibilitychange'))
    expect(sent).toHaveLength(1)
  })
})

describe('custom events', () => {
  it('sends the name and drops the data', () => {
    const { window, sent } = load({ url: 'https://shop.example/swap' })
    const api = (
      window as unknown as {
        node101Analytics: { track: (n: string, d?: unknown) => void }
      }
    ).node101Analytics
    api.track('swap_clicked', { wallet: 'GABC', amount: 5 })
    const body = sent.at(-1)?.body
    expect(body).toEqual({
      site: 'st_abc123',
      type: 'event',
      url: '/swap',
      name: 'swap_clicked',
    })
    expect(JSON.stringify(body)).not.toContain('GABC')
  })
})

describe('storage', () => {
  it('leaves no cookie and no storage entry behind', () => {
    const { window } = load()
    window.history.pushState({}, '', '/x')
    expect(window.document.cookie).toBe('')
    expect(window.localStorage.length).toBe(0)
    expect(window.sessionStorage.length).toBe(0)
  })
})
