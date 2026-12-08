import {
  BreakdownRow,
  CustomEventRow,
  Site,
  StatsSummary,
  TimeseriesPoint,
  VerifyResult,
} from '@n101/schemas'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { z } from 'zod'
import { dnsVerifier } from './dns-verifier.ts'
import { harness, pageview } from './test-helpers.ts'
import type { Harness } from './test-helpers.ts'

let h: Harness
const RANGE = 'from=2026-12-01&to=2026-12-07'

beforeEach(async () => {
  h = await harness()
})
afterEach(() => h.storage.close())

describe('sites', () => {
  it('adds a site as pending, with a key and a verification token', async () => {
    const res = await h.api('/sites', {
      method: 'POST',
      body: { domain: 'Shop.Example.com', name: ' Shop ' },
    })
    expect(res.status).toBe(201)
    const site = Site.parse(await res.json())
    expect(site).toMatchObject({
      domain: 'shop.example.com',
      name: 'Shop',
      status: 'pending',
      firstEventAt: null,
      storedEvents: 0,
    })
    expect(site.key).toMatch(/^st_[A-Za-z0-9]{8}$/)
  })

  it('is idempotent per domain', async () => {
    const a = (await (
      await h.api('/sites', {
        method: 'POST',
        body: { domain: 'x.example.com' },
      })
    ).json()) as { id: string }
    const again = await h.api('/sites', {
      method: 'POST',
      body: { domain: 'x.example.com' },
    })
    expect(again.status).toBe(200)
    expect(((await again.json()) as { id: string }).id).toBe(a.id)
  })

  it.each(['', 'not a host', 'https://x.example.com', 'localhost'])(
    'rejects %j',
    async (domain) => {
      expect(
        (await h.api('/sites', { method: 'POST', body: { domain } })).status,
      ).toBe(400)
    },
  )

  it('verifies through the dev verifier and keeps the record', async () => {
    const site = (await (
      await h.api('/sites', {
        method: 'POST',
        body: { domain: 'x.example.com' },
      })
    ).json()) as { id: string }
    const res = VerifyResult.parse(
      await (
        await h.api(`/sites/${site.id}/verify`, { method: 'POST' })
      ).json(),
    )
    expect(res.status).toBe('verified')
    expect(res.record.name).toBe('_node101-verify.x.example.com')
    const after = Site.parse(await (await h.api(`/sites/${site.id}`)).json())
    expect(after.status).toBe('verified')
  })

  it('stays pending until the TXT record is visible, then verifies', async () => {
    let published: string[][] = []
    h.deps.verifier = dnsVerifier(() => Promise.resolve(published))
    const site = (await (
      await h.api('/sites', {
        method: 'POST',
        body: { domain: 'x.example.com' },
      })
    ).json()) as {
      id: string
      verificationToken: string
    }
    const first = VerifyResult.parse(
      await (
        await h.api(`/sites/${site.id}/verify`, { method: 'POST' })
      ).json(),
    )
    expect(first.status).toBe('pending')
    expect(
      Site.parse(await (await h.api(`/sites/${site.id}`)).json()).status,
    ).toBe('pending')
    published = [[`node101-verify=${site.verificationToken}`]]
    const second = VerifyResult.parse(
      await (
        await h.api(`/sites/${site.id}/verify`, { method: 'POST' })
      ).json(),
    )
    expect(second.status).toBe('verified')
  })

  it('shows first event time and stored count once events arrive', async () => {
    await h.send(pageview(h.sites.a))
    await h.send(pageview(h.sites.a, '/b'))
    const site = Site.parse(await (await h.api('/sites/s_a')).json())
    expect(site.storedEvents).toBe(2)
    expect(site.firstEventAt).toBe(new Date(h.clock.now).toISOString())
  })

  it('answers 404 for an unknown site', async () => {
    expect((await h.api('/sites/s_nope')).status).toBe(404)
  })
})

describe('statistics endpoints', () => {
  beforeEach(async () => {
    await h.send(
      { ...pageview(h.sites.a, '/swap'), referrer: 'https://google.com/' },
      { headers: { 'cf-ipcountry': 'TR' } },
    )
    h.clock.now += 5 * 60_000
    await h.send(pageview(h.sites.a, '/pricing'))
    await h.send({
      ...pageview(h.sites.a),
      type: 'event',
      name: 'swap_clicked',
    })
    await h.send(pageview(h.sites.a), { ua: 'curl/8', ip: '203.0.113.9' })
  })

  it('summary: verified counts with the suspect share next to them', async () => {
    const s = StatsSummary.parse(
      await (await h.api(`/sites/s_a/summary?${RANGE}&trust=verified`)).json(),
    )
    expect(s.current.pageViews).toBe(2)
    expect(s.current.visits).toBe(1)
    expect(s.suspect).toMatchObject({ pageViews: 1, verifiedPageViews: 2 })
    expect(s.suspect.sharePct).toBeCloseTo(100 / 3, 6)
    const all = StatsSummary.parse(
      await (await h.api(`/sites/s_a/summary?${RANGE}&trust=all`)).json(),
    )
    expect(all.current.pageViews).toBe(3)
  })

  it('defaults to verified traffic', async () => {
    const s = StatsSummary.parse(
      await (await h.api(`/sites/s_a/summary?${RANGE}`)).json(),
    )
    expect(s.current.pageViews).toBe(2)
  })

  it('timeseries: one point per day', async () => {
    const t = z
      .array(TimeseriesPoint)
      .parse(await (await h.api(`/sites/s_a/timeseries?${RANGE}`)).json())
    expect(t).toHaveLength(7)
    expect(t.at(-1)).toMatchObject({
      date: '2026-12-07',
      pageViews: 2,
      suspectPageViews: 1,
      uniqueVisitors: 1,
    })
  })

  it('breakdown: every dimension', async () => {
    for (const dimension of [
      'page',
      'referrer',
      'country',
      'browser',
      'os',
      'device',
    ])
      z.array(BreakdownRow).parse(
        await (
          await h.api(`/sites/s_a/breakdown?${RANGE}&dimension=${dimension}`)
        ).json(),
      )
    const pages = z
      .array(BreakdownRow)
      .parse(
        await (
          await h.api(`/sites/s_a/breakdown?${RANGE}&dimension=page`)
        ).json(),
      )
    expect(pages.map((p) => p.key).sort()).toEqual(['/pricing', '/swap'])
    const countries = z
      .array(BreakdownRow)
      .parse(
        await (
          await h.api(`/sites/s_a/breakdown?${RANGE}&dimension=country`)
        ).json(),
      )
    expect(countries.map((c) => c.key)).toEqual(['TR'])
  })

  it('events: custom events with trend', async () => {
    const rows = z
      .array(CustomEventRow)
      .parse(await (await h.api(`/sites/s_a/events?${RANGE}`)).json())
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      name: 'swap_clicked',
      count: 1,
      trend: [0, 0, 0, 0, 0, 0, 1],
    })
  })

  it('sparkline: last 7 days of verified visitors', async () => {
    expect(await (await h.api('/sites/s_a/sparkline')).json()).toEqual([
      0, 0, 0, 0, 0, 0, 1,
    ])
  })

  it('refuses bad queries', async () => {
    for (const q of [
      'from=2026-12-07&to=2026-12-01',
      'from=2026-12-01',
      'from=yesterday&to=today',
      'from=2024-01-01&to=2026-12-07', // over the range limit
      `${RANGE}&trust=maybe`,
    ])
      expect((await h.api(`/sites/s_a/summary?${q}`)).status, q).toBe(400)
    expect(
      (await h.api(`/sites/s_a/breakdown?${RANGE}&dimension=ip`)).status,
    ).toBe(400)
    expect((await h.api(`/sites/s_a/breakdown?${RANGE}`)).status).toBe(400)
  })
})

describe('CORS for the portal', () => {
  it('allows the portal origin and nobody else', async () => {
    const pre = await h.app.request('/api/sites', {
      method: 'OPTIONS',
      headers: {
        origin: 'http://localhost:3000',
        'access-control-request-method': 'GET',
        'access-control-request-headers': 'authorization',
      },
    })
    expect(pre.headers.get('access-control-allow-origin')).toBe(
      'http://localhost:3000',
    )
    const other = await h.app.request('/api/sites', {
      method: 'OPTIONS',
      headers: {
        origin: 'https://evil.example',
        'access-control-request-method': 'GET',
      },
    })
    expect(other.headers.get('access-control-allow-origin')).toBeNull()
  })
})

describe('errors', () => {
  it('returns a generic 500 and logs no request data', async () => {
    h.storage.close()
    const logs: string[] = []
    const orig = console.error
    console.error = (...a: unknown[]) => logs.push(a.map(String).join(' '))
    try {
      const res = await h.api('/sites')
      expect(res.status).toBe(500)
      expect(await res.json()).toEqual({ error: 'Internal error.' })
    } finally {
      console.error = orig
    }
    expect(logs.join('\n')).not.toContain('token-a')
  })
})
