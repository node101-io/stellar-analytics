import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { collect } from './ingest.ts'
import { RateLimiter } from './rate-limit.ts'
import { T0, fakeAddress, harness, pageview } from './test-helpers.ts'
import type { Harness } from './test-helpers.ts'

const IP = '203.0.113.77'
const UA =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36 UniqueMarker7f3a9'

let h: Harness
let logged: string[]

beforeEach(async () => {
  h = await harness({ trustProxy: true })
  logged = []
  for (const level of ['log', 'info', 'warn', 'error', 'debug'] as const)
    vi.spyOn(console, level).mockImplementation((...args: unknown[]) => {
      logged.push(args.map(String).join(' '))
    })
})
afterEach(() => {
  vi.restoreAllMocks()
  h.storage.close()
})

describe('no IP, no raw user agent at rest', () => {
  it('stores neither, in any table, and never logs them', async () => {
    const calls = [
      h.send(pageview(h.sites.a, '/swap'), { ip: IP, ua: UA }),
      h.send(
        { ...pageview(h.sites.a), type: 'event', name: 'swap_clicked' },
        { ip: IP, ua: UA },
      ),
      // proxy headers carry the address too
      h.send(pageview(h.sites.a), {
        ip: '10.0.0.1',
        ua: UA,
        headers: { 'x-forwarded-for': IP, 'cf-connecting-ip': IP },
      }),
      // failing requests must not leak either
      h.send('{not json', { ip: IP, ua: UA }),
      h.send(pageview(h.sites.a), {
        ip: IP,
        ua: UA,
        origin: 'https://evil.example',
      }),
    ]
    const statuses = (await Promise.all(calls)).map((r) => r.status)
    expect(statuses).toEqual([202, 202, 202, 400, 403])

    const dump = JSON.stringify(h.storage.dump())
    for (const secret of [
      IP,
      '203.0.113',
      'UniqueMarker7f3a9',
      'X11',
      'Linux x86_64',
    ])
      expect(dump, `stored: ${secret}`).not.toContain(secret)
    expect(logged.join('\n')).not.toContain(IP)
    expect(logged.join('\n')).not.toContain('UniqueMarker')

    // Derived classes are all that remains.
    const events = h.storage.dump().events ?? []
    expect(events).toHaveLength(3)
    expect(events[0]).toMatchObject({
      browser: 'Chrome',
      os: 'Linux',
      device: 'Desktop',
    })
  })

  it('has no column that could hold one', () => {
    const columns = new Set<string>()
    const probe = h.storage as unknown as {
      db: { prepare: (s: string) => { all: () => { name: string }[] } }
    }
    for (const table of [
      'tenants',
      'members',
      'sites',
      'events',
      'daily_salts',
    ])
      for (const c of probe.db.prepare(`PRAGMA table_info(${table})`).all())
        columns.add(c.name)
    for (const bad of [
      'ip',
      'ip_address',
      'user_agent',
      'ua',
      'raw_ua',
      'remote_addr',
    ])
      expect(columns.has(bad), bad).toBe(false)
  })
})

describe('daily visitor key', () => {
  const input = (nowMs: number, ip = IP, ua = UA) => ({
    body: JSON.stringify(pageview(h.sites.a)),
    origin: 'https://a.example.org',
    ip,
    userAgent: ua,
    country: null,
    nowMs,
  })
  const deps = () => ({
    storage: h.storage,
    salts: h.salts,
    rateLimiter: new RateLimiter(),
  })
  const keys = async () =>
    (h.storage.dump().events ?? []).map((e) => String(e.visitor_key))

  it('is the same within a day and different on the next one', async () => {
    const hour = 3_600_000
    await collect(input(T0), deps())
    await collect(input(T0 + 4 * hour), deps()) // same UTC day
    await collect(input(T0 + 24 * hour), deps()) // next day
    const [a, b, c] = await keys()
    expect(a).toBe(b)
    expect(c).not.toBe(a)
    expect(a).toMatch(/^[0-9a-f]{32}$/)
  })

  it('differs per site and per visitor', async () => {
    await collect(input(T0), deps())
    await collect(
      {
        ...input(T0),
        body: JSON.stringify(pageview(h.sites.b)),
        origin: 'https://b.example.org',
      },
      deps(),
    )
    await collect(input(T0, '203.0.113.78'), deps())
    await collect(input(T0, IP, `${UA} x`), deps())
    expect(new Set(await keys()).size).toBe(4)
  })

  it('cannot be recomputed after the day: yesterday salt is deleted', async () => {
    await collect(input(T0), deps())
    expect(h.storage.dump().daily_salts?.map((r) => r.day)).toEqual([
      '2026-12-07',
    ])
    await collect(input(T0 + 24 * 3_600_000), deps())
    expect(h.storage.dump().daily_salts?.map((r) => r.day)).toEqual([
      '2026-12-08',
    ])
  })

  it('rows of two days share no value that could link them', async () => {
    await collect(input(T0), deps())
    await collect(input(T0 + 24 * 3_600_000), deps())
    const [d1, d2] = h.storage.dump().events ?? []
    expect(d1?.visitor_key).not.toBe(d2?.visitor_key)
  })
})

describe('wallet addresses never reach the database', () => {
  const stored = () => h.storage.dump().events ?? []

  it('replaces an account address in the path', async () => {
    await h.send(pageview(h.sites.a, `/account/${fakeAddress('G')}`))
    expect(stored()[0]?.normalized_path).toBe('/account/{account}')
  })

  it('replaces a secret key and keeps it out of everything', async () => {
    await h.send(pageview(h.sites.a, `/import/${fakeAddress('S')}`))
    expect(stored()[0]?.normalized_path).toBe('/import/{redacted}')
    expect(JSON.stringify(h.storage.dump())).not.toContain(fakeAddress('S'))
    expect(logged.join('\n')).not.toContain(fakeAddress('S'))
  })

  it('cleans query strings and utm values', async () => {
    await h.send(
      pageview(
        h.sites.a,
        `/pay?account=${fakeAddress('G')}&utm_source=${fakeAddress('G')}&utm_medium=email#${fakeAddress('G')}`,
      ),
    )
    const row = stored()[0]
    expect(row?.normalized_path).toBe('/pay')
    expect(row?.utm_source).toBe('{account}')
    expect(row?.utm_medium).toBe('email')
    expect(JSON.stringify(h.storage.dump())).not.toContain(fakeAddress('G'))
  })

  it('refuses an event named like an address', async () => {
    const res = await h.send({
      ...pageview(h.sites.a),
      type: 'event',
      name: fakeAddress('G'),
    })
    expect(res.status).toBe(400)
    expect(stored()).toHaveLength(0)
  })

  it('drops the reserved data field', async () => {
    await h.send({
      ...pageview(h.sites.a),
      type: 'event',
      name: 'swap',
      data: { wallet: fakeAddress('G') },
    })
    expect(stored()).toHaveLength(1)
    expect(JSON.stringify(h.storage.dump())).not.toContain(fakeAddress('G'))
  })

  it('stores referrers as a bare domain', async () => {
    await h.send({
      ...pageview(h.sites.a),
      referrer: `https://www.news.example/story/${fakeAddress('G')}?q=secret`,
    })
    expect(stored()[0]?.referrer_domain).toBe('news.example')
  })

  it('keeps country to two letters', async () => {
    await h.send(pageview(h.sites.a), { headers: { 'cf-ipcountry': 'tr' } })
    await h.send(pageview(h.sites.a), { headers: { 'cf-ipcountry': 'Turkey' } })
    await h.send(pageview(h.sites.a), { headers: { 'cf-ipcountry': 'XX' } })
    expect(stored().map((e) => e.country)).toEqual(['TR', null, null])
  })
})
