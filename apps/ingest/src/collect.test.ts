import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanCountry, originHost, referrerDomain } from './ingest.ts'
import { SAFARI, harness, pageview } from './test-helpers.ts'
import type { Harness } from './test-helpers.ts'

let h: Harness
const rows = () => h.storage.dump().events ?? []

afterEach(() => h.storage.close())

describe('collect: validation', () => {
  beforeEach(async () => {
    h = await harness()
  })

  it('accepts a page view with 202 and no body', async () => {
    const res = await h.send(pageview(h.sites.a, '/pricing'))
    expect(res.status).toBe(202)
    expect(await res.text()).toBe('')
    expect(rows()).toHaveLength(1)
  })

  it('uses the server clock, not the client', async () => {
    await h.send({ ...pageview(h.sites.a), ts: 1, timestamp: 1 })
    expect(rows()[0]?.ts).toBe(h.clock.now)
  })

  it.each([
    ['not json', '{oops', 400],
    ['wrong shape', JSON.stringify({ site: 'nope' }), 400],
    [
      'no name on a custom event',
      JSON.stringify({ site: 'st_siteA00001', type: 'event', url: '/' }),
      400,
    ],
    [
      'too large',
      JSON.stringify({ ...pageview(undefined), url: `/${'a'.repeat(5000)}` }),
      413,
    ],
  ])('rejects %s', async (_n, body, status) => {
    const res = await h.send(body)
    expect(res.status).toBe(status)
    expect(rows()).toHaveLength(0)
  })

  it('answers 404 for an unknown site key', async () => {
    const res = await h.send({
      site: 'st_doesnotexist',
      type: 'pageview',
      url: '/',
    })
    expect(res.status).toBe(404)
  })
})

describe('collect: Origin check', () => {
  beforeEach(async () => {
    h = await harness()
  })

  it('refuses a page on another domain, stores nothing', async () => {
    const res = await h.send(pageview(h.sites.a), {
      origin: 'https://evil.example',
    })
    expect(res.status).toBe(403)
    expect(rows()).toHaveLength(0)
  })

  it('treats subdomains as different sites', async () => {
    const res = await h.send(pageview(h.sites.a), {
      origin: 'https://www.a.example.org',
    })
    expect(res.status).toBe(403)
  })

  it('ignores scheme and port', async () => {
    const res = await h.send(pageview(h.sites.a), {
      origin: 'http://A.example.org:8443',
    })
    expect(res.status).toBe(202)
  })

  it('keeps a request without Origin, labelled suspect', async () => {
    const res = await h.send(pageview(h.sites.a), { origin: null })
    expect(res.status).toBe(202)
    expect(rows()[0]?.trust).toBe('suspect')
  })

  it('refuses the opaque "null" origin', async () => {
    const res = await h.send(pageview(h.sites.a), { origin: 'null' })
    expect(res.status).toBe(403)
  })

  it('answers the CORS preflight and echoes the origin', async () => {
    const pre = await h.app.request('/e', {
      method: 'OPTIONS',
      headers: {
        origin: 'https://a.example.org',
        'access-control-request-method': 'POST',
      },
    })
    expect(pre.status).toBe(204)
    expect(pre.headers.get('access-control-allow-origin')).toBe(
      'https://a.example.org',
    )
    const res = await h.send(pageview(h.sites.a))
    expect(res.headers.get('access-control-allow-origin')).toBe(
      'https://a.example.org',
    )
  })
})

describe('collect: suspect traffic is kept and labelled', () => {
  beforeEach(async () => {
    h = await harness()
  })

  it('labels a normal browser verified', async () => {
    await h.send(pageview(h.sites.a))
    expect(rows()[0]?.trust).toBe('verified')
  })

  it.each([
    'curl/8.7.1',
    'python-requests/2.32.3',
    'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 HeadlessChrome/126.0.0.0 Safari/537.36',
    '',
  ])('labels automation user agent %j suspect', async (ua) => {
    const res = await h.send(pageview(h.sites.a), { ua })
    expect(res.status).toBe(202)
    expect(rows()[0]?.trust).toBe('suspect')
  })

  it('labels the browser automation flag suspect', async () => {
    await h.send({ ...pageview(h.sites.a), automated: true })
    expect(rows()[0]?.trust).toBe('suspect')
  })

  it('does not call a real browser a bot', async () => {
    await h.send(pageview(h.sites.a), { ua: SAFARI })
    expect(rows()[0]?.trust).toBe('verified')
  })
})

describe('collect: rate limit', () => {
  beforeEach(async () => {
    h = await harness({
      rate: { windowMs: 60_000, suspectAfter: 3, rejectAfter: 5 },
    })
  })

  it('keeps and labels the burst, then refuses the flood', async () => {
    const statuses: number[] = []
    for (let i = 0; i < 7; i++)
      statuses.push((await h.send(pageview(h.sites.a))).status)
    expect(statuses).toEqual([202, 202, 202, 202, 202, 429, 429])
    expect(rows().map((r) => r.trust)).toEqual([
      'verified',
      'verified',
      'verified',
      'suspect',
      'suspect',
    ])
  })

  it('is per visitor: someone else is not affected', async () => {
    for (let i = 0; i < 6; i++) await h.send(pageview(h.sites.a))
    const other = await h.send(pageview(h.sites.a), { ip: '198.51.100.99' })
    expect(other.status).toBe(202)
    expect(rows().at(-1)?.trust).toBe('verified')
  })

  it('starts over after the window', async () => {
    for (let i = 0; i < 6; i++) await h.send(pageview(h.sites.a))
    h.clock.now += 61_000
    expect((await h.send(pageview(h.sites.a))).status).toBe(202)
    expect(rows().at(-1)?.trust).toBe('verified')
  })
})

describe('collect: stored fields', () => {
  beforeEach(async () => {
    h = await harness()
  })

  it('stores utm values, referrer domain, page and event name', async () => {
    await h.send({
      ...pageview(
        h.sites.a,
        '/swap?utm_source=news&utm_medium=email&utm_campaign=launch&x=1',
      ),
      referrer: 'https://www.Google.com/search?q=x',
    })
    await h.send({
      ...pageview(h.sites.a, '/swap'),
      type: 'event',
      name: 'swap_clicked',
    })
    expect(rows()[0]).toMatchObject({
      type: 'pageview',
      normalized_path: '/swap',
      referrer_domain: 'google.com',
      utm_source: 'news',
      utm_medium: 'email',
      utm_campaign: 'launch',
      event_name: null,
    })
    expect(rows()[1]).toMatchObject({
      type: 'event',
      event_name: 'swap_clicked',
    })
  })

  it('does not treat the site itself as a referrer', () => {
    expect(
      referrerDomain('https://a.example.org/home', 'a.example.org'),
    ).toBeNull()
    expect(
      referrerDomain('https://www.a.example.org/', 'a.example.org'),
    ).toBeNull()
    expect(
      referrerDomain('android-app://com.google', 'a.example.org'),
    ).toBeNull()
    expect(referrerDomain('garbage', 'a.example.org')).toBeNull()
    expect(referrerDomain(undefined, 'a.example.org')).toBeNull()
  })

  it('reads hosts and countries defensively', () => {
    expect(originHost('https://Shop.Example:8443')).toBe('shop.example')
    expect(originHost('null')).toBeNull()
    expect(originHost('::::')).toBeNull()
    expect(cleanCountry('de')).toBe('DE')
    expect(cleanCountry('T1')).toBeNull()
    expect(cleanCountry('DEU')).toBeNull()
    expect(cleanCountry(null)).toBeNull()
  })
})

describe('tracker file and demo page', () => {
  beforeEach(async () => {
    h = await harness()
  })

  it('serves a versioned tracker with long cache and CORS', async () => {
    const res = await h.app.request('/v/1.0.0/sc.js')
    expect(res.status).toBe(200)
    expect(res.headers.get('cache-control')).toContain('immutable')
    expect(res.headers.get('access-control-allow-origin')).toBe('*')
    expect(res.headers.get('content-type')).toContain('javascript')
  })

  it('has no "latest" and refuses path tricks', async () => {
    for (const p of [
      '/v/latest/sc.js',
      '/v/9.9.9/sc.js',
      '/v/..%2f..%2fetc/sc.js',
      '/v/1.0/sc.js',
    ])
      expect((await h.app.request(p)).status, p).toBe(404)
  })

  it('shows the demo page with the real integrity hash', async () => {
    const html = await (await h.app.request('/demo?site=st_siteA00001')).text()
    expect(html).toContain('integrity="sha384-test"')
    expect(html).toContain('data-site="st_siteA00001"')
  })

  it('ignores a malicious site parameter', async () => {
    const html = await (
      await h.app.request('/demo?site=%22%3E%3Cscript%3Ealert(1)%3C/script%3E')
    ).text()
    expect(html).not.toContain('alert(1)')
  })

  it('tells the demo page whether its hostname matches the site, and where the dashboard is', async () => {
    const wrong = await (
      await h.app.request('http://localhost/demo/check?site=st_siteA00001')
    ).json()
    expect(wrong).toEqual({
      known: true,
      domain: 'a.example.org',
      pageHost: 'localhost',
      match: false,
      dashboardUrl: 'http://localhost:3000/sites/s_a',
    })
    const right = await (
      await h.app.request('http://a.example.org/demo/check?site=st_siteA00001')
    ).json()
    expect(right).toMatchObject({ match: true })
    const unknown = await (
      await h.app.request('http://localhost/demo/check?site=st_nope')
    ).json()
    expect(unknown).toEqual({
      known: false,
      domain: null,
      pageHost: 'localhost',
      match: false,
      dashboardUrl: null,
    })
  })

  it('reports what the server stored today, so the demo page can prove the tracker works', async () => {
    const stats = async () =>
      (await (
        await h.app.request(
          'http://a.example.org/demo/stats?site=st_siteA00001',
        )
      ).json()) as { pageViews: number; events: number }
    expect(await stats()).toEqual({ pageViews: 0, events: 0 })
    await h.send(pageview(h.sites.a, '/one'))
    await h.send(pageview(h.sites.a, '/two'))
    await h.send({
      ...pageview(h.sites.a),
      type: 'event',
      name: 'demo_clicked',
    })
    // suspect traffic is stored too, so it counts here
    await h.send(pageview(h.sites.a), { ua: 'curl/8', ip: '203.0.113.9' })
    // another site's events are not counted
    await h.send(pageview(h.sites.b), { origin: 'https://b.example.org' })
    expect(await stats()).toEqual({ pageViews: 3, events: 1 })
    // yesterday is not today
    h.clock.now += 24 * 3_600_000
    expect(await stats()).toEqual({ pageViews: 0, events: 0 })
  })

  it('does not report stats for an unknown site, or at all when the demo is off', async () => {
    expect(
      (await h.app.request('http://localhost/demo/stats?site=st_nope')).status,
    ).toBe(404)
    const off = await harness({ enableDemo: false })
    expect(
      (await off.app.request('http://localhost/demo/stats?site=st_siteA00001'))
        .status,
    ).toBe(404)
    off.storage.close()
  })

  it('the demo page shows the real tag and reads the server back', async () => {
    const html = await (await h.app.request('/demo?site=st_siteA00001')).text()
    expect(html).toContain('/v/1.0.0/sc.js')
    expect(html).toContain('integrity=&#34;sha384-test&#34;') // the tag is shown escaped
    expect(html).toContain('/demo/stats?site=')
    expect(html).toContain('Stored by the server today')
    expect(html).toContain('real tracker')
  })

  it('is off when the demo is disabled', async () => {
    const off = await harness({ enableDemo: false })
    expect((await off.app.request('/demo')).status).toBe(404)
    off.storage.close()
  })
})
