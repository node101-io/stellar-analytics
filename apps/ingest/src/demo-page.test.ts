import { JSDOM } from 'jsdom'
import { describe, expect, it } from 'vitest'
import { demoPage } from './demo-page.ts'

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

interface Counts {
  pageViews: number
  events: number
}

/** Run the page's own script in jsdom, with the server answers faked. */
function open(opts: { check: Record<string, unknown>; counts: () => Counts }) {
  const html = demoPage({
    origin: 'http://demo.localhost:8787',
    version: '1.0.0',
    integrity: 'sha384-test',
    siteKey: 'st_abc12345',
  })
  const tracked: string[] = []
  const dom = new JSDOM(html, {
    url: 'http://demo.localhost:8787/demo?site=st_abc12345',
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    beforeParse(window) {
      Object.assign(window, {
        // The real tracker is a separate <script src>, which jsdom does not load.
        node101Analytics: { track: (name: string) => tracked.push(name) },
        fetch: (url: string) =>
          Promise.resolve({
            ok: true,
            json: () =>
              Promise.resolve(
                url.includes('/demo/check') ? opts.check : opts.counts(),
              ),
          }),
      })
    },
  })
  const $ = (id: string) => dom.window.document.getElementById(id)
  return { dom, $, tracked }
}

const OK_CHECK = {
  known: true,
  domain: 'demo.localhost',
  pageHost: 'demo.localhost',
  match: true,
  dashboardUrl: 'http://localhost:3000/sites/s_1',
}

describe('the demo page script', () => {
  it('shows the server count, then how much it grew after the buttons were pressed', async () => {
    const counts = { pageViews: 10, events: 2 }
    const { $, tracked } = open({
      check: OK_CHECK,
      counts: () => ({ ...counts }),
    })
    await sleep(1500) // baseline is taken just after the tracker's first page view
    expect($('pv')?.textContent).toBe('10')
    expect($('ev')?.textContent).toBe('2')
    expect($('pvd')?.textContent).toBe('')

    // What the real tracker would have sent, and the server stored:
    counts.pageViews += 2
    counts.events += 1
    $('nav')?.click()
    $('evt')?.click()
    await sleep(1800)
    expect($('pv')?.textContent).toBe('12')
    expect($('pvd')?.textContent).toBe('+2')
    expect($('evd')?.textContent).toBe('+1')
    expect(tracked).toEqual(['demo_clicked'])
    const log = $('log')?.textContent ?? ''
    expect(log).toContain('page view (no reload): /demo/pricing')
    expect(log).toContain('custom event: demo_clicked')
  })

  it('links to the dashboard once the hostname matches', async () => {
    const { $ } = open({
      check: OK_CHECK,
      counts: () => ({ pageViews: 0, events: 0 }),
    })
    await sleep(100)
    expect($('dash')?.hidden).toBe(false)
    expect($('dashlink')?.getAttribute('href')).toBe(
      'http://localhost:3000/sites/s_1',
    )
    expect($('check')?.textContent).toContain('hostname matches')
  })

  it('says what is wrong when the page is on another host than the site', async () => {
    const { $ } = open({
      check: {
        ...OK_CHECK,
        match: false,
        pageHost: 'localhost',
        dashboardUrl: null,
      },
      counts: () => ({ pageViews: 0, events: 0 }),
    })
    await sleep(100)
    expect($('check')?.textContent).toContain('refuses the events (403)')
    expect($('check')?.textContent).toContain('http://demo.localhost:')
    expect($('dash')?.hidden).toBe(true)
  })

  it('says so when the site key is unknown', async () => {
    const { $ } = open({
      check: {
        known: false,
        domain: null,
        pageHost: 'demo.localhost',
        match: false,
        dashboardUrl: null,
      },
      counts: () => ({ pageViews: 0, events: 0 }),
    })
    await sleep(100)
    expect($('check')?.textContent).toContain('not known')
  })

  it('explains the wallet button and keeps working without the tracker', async () => {
    const { dom, $ } = open({
      check: OK_CHECK,
      counts: () => ({ pageViews: 0, events: 0 }),
    })
    delete (dom.window as unknown as Record<string, unknown>).node101Analytics
    $('wallet')?.click()
    $('evt')?.click()
    await sleep(50)
    const log = $('log')?.textContent ?? ''
    expect(log).toContain('/demo/account/G')
    expect(log).toContain('{account}')
    expect(log).toContain('tracker not loaded')
  })

  it('shows only instructions when no site key is given', () => {
    const html = demoPage({
      origin: 'http://x',
      version: '1.0.0',
      integrity: 'sha384-test',
      siteKey: null,
    })
    expect(html).toContain('?site=st_')
    expect(html).not.toContain('Stored by the server today')
  })

  it('never puts a hostile site key into the page', () => {
    const html = demoPage({
      origin: 'http://x',
      version: '1.0.0',
      integrity: 'sha384-test',
      siteKey: '"><script>alert(1)</script>',
    })
    expect(html).not.toContain('alert(1)')
  })
})
