import { describe, expect, it } from 'vitest'
import * as stats from './stats.ts'
import type { StoredEvent } from './storage.ts'

const MIN = 60_000
const D1 = Date.UTC(2026, 11, 1) // 2026-12-01 00:00 UTC

function ev(over: Partial<StoredEvent> & { at: number }): StoredEvent {
  const { at, ...rest } = over
  return {
    siteId: 's',
    ts: D1 + at,
    type: 'pageview',
    path: '/',
    referrerDomain: null,
    country: 'US',
    browser: 'Chrome',
    os: 'macOS',
    device: 'Desktop',
    utmSource: null,
    utmMedium: null,
    utmCampaign: null,
    visitorKey: 'v1',
    trust: 'verified',
    eventName: null,
    ...rest,
  }
}

const range = { from: '2026-12-01', to: '2026-12-01' }
const day = (events: StoredEvent[], r = range) => stats.dayStats(events, r)

describe('date helpers', () => {
  it('lists days and builds the previous range', () => {
    expect(stats.eachDay({ from: '2026-12-30', to: '2027-01-02' })).toEqual([
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
    ])
    expect(
      stats.previousRange({ from: '2026-12-05', to: '2026-12-07' }),
    ).toEqual({
      from: '2026-12-02',
      to: '2026-12-04',
    })
    expect(stats.windowMs(range)).toEqual([D1, D1 + 86_400_000])
  })
})

describe('visits (30-minute gap, D-024)', () => {
  it('splits one visitor into visits at gaps over 30 minutes', () => {
    const d = day([
      ev({ at: 0 }),
      ev({ at: 10 * MIN, path: '/a' }),
      ev({ at: 40 * MIN, path: '/b' }), // exactly 30 min after the last: same visit
      ev({ at: 71 * MIN }), // 31 min gap: new visit
    ])[0]
    expect(d?.verified.visits).toBe(2)
    expect(d?.verified.visitors).toBe(1)
    expect(d?.verified.pageViews).toBe(4)
  })

  it('counts a single page view as a bounce with 0 seconds', () => {
    const d = day([ev({ at: 0 })])[0]?.verified
    expect(d).toMatchObject({ visits: 1, bouncedVisits: 1, sessionSeconds: 0 })
  })

  it('does not count a visit with a custom event as a bounce', () => {
    const d = day([
      ev({ at: 0 }),
      ev({ at: 5 * MIN, type: 'event', eventName: 'x' }),
    ])[0]?.verified
    expect(d).toMatchObject({ visits: 1, bouncedVisits: 0, pageViews: 1 })
    expect(d?.sessionSeconds).toBe(300)
  })

  it('does not count two page views as a bounce', () => {
    const d = day([ev({ at: 0 }), ev({ at: MIN })])[0]?.verified
    expect(d).toMatchObject({ visits: 1, bouncedVisits: 0, sessionSeconds: 60 })
  })

  it('counts visitors separately', () => {
    const d = day([
      ev({ at: 0, visitorKey: 'a' }),
      ev({ at: 0, visitorKey: 'b' }),
    ])[0]
    expect(d?.verified).toMatchObject({ visitors: 2, visits: 2 })
  })
})

describe('summary', () => {
  const two = { from: '2026-12-01', to: '2026-12-02' }
  const events = [
    ev({ at: 0, visitorKey: 'a' }),
    ev({ at: MIN, visitorKey: 'a' }),
    ev({ at: 0, visitorKey: 'b', trust: 'suspect' }),
    ev({ at: 86_400_000, visitorKey: 'c' }),
  ]

  it('is verified-only by default and shows the suspect share next to it', () => {
    const days = day(events, two)
    const s = stats.summary(
      days,
      day([], { from: '2026-11-29', to: '2026-11-30' }),
      'verified',
    )
    expect(s.current.pageViews).toBe(3)
    expect(s.current.visits).toBe(2)
    expect(s.suspect).toEqual({
      pageViews: 1,
      verifiedPageViews: 3,
      sharePct: 25,
    })
    expect(s.previous).toBeNull()
    expect(s.uniqueVisitorsMode).toBe('avg-daily')
  })

  it('"all" adds suspect traffic and de-duplicates visitors inside a day', () => {
    const days = day(events, two)
    expect(stats.aggregate(days, 'all').pageViews).toBe(4)
    // day 1: a + b = 2, day 2: c = 1, average 1.5, rounded to 2
    expect(stats.aggregate(days, 'all').uniqueVisitors).toBe(2)
    expect(stats.aggregate(days, 'verified').uniqueVisitors).toBe(1)
  })

  it('reports daily mode for one day and a previous period when it has views', () => {
    const prev = day([ev({ at: -86_400_000, visitorKey: 'z' })], {
      from: '2026-11-30',
      to: '2026-11-30',
    })
    const s = stats.summary(day(events, range), prev, 'verified')
    expect(s.uniqueVisitorsMode).toBe('daily')
    expect(s.previous?.pageViews).toBe(1)
  })

  it('has zero suspect share when there is no traffic', () => {
    expect(stats.summary(day([]), day([]), 'all').suspect.sharePct).toBe(0)
  })
})

describe('timeseries', () => {
  it('has one point per day, zeros included, verified numbers only', () => {
    const r = { from: '2026-12-01', to: '2026-12-03' }
    const t = stats.timeseries(
      day(
        [
          ev({ at: 0 }),
          ev({ at: 0, visitorKey: 'bot', trust: 'suspect' }),
          ev({ at: 2 * 86_400_000 }),
        ],
        r,
      ),
    )
    expect(t.map((p) => p.date)).toEqual([
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
    ])
    expect(t.map((p) => p.pageViews)).toEqual([1, 0, 1])
    expect(t.map((p) => p.suspectPageViews)).toEqual([1, 0, 0])
    expect(t[1]).toMatchObject({
      uniqueVisitors: 0,
      bounceRate: 0,
      avgSessionSeconds: 0,
    })
  })
})

describe('breakdown', () => {
  const events = [
    ev({ at: 0, visitorKey: 'a', path: '/swap', referrerDomain: 'google.com' }),
    ev({
      at: MIN,
      visitorKey: 'a',
      path: '/swap',
      referrerDomain: 'google.com',
    }),
    ev({ at: 0, visitorKey: 'b', path: '/account/{account}', country: null }),
    ev({
      at: 0,
      visitorKey: 'bot',
      path: '/swap',
      trust: 'suspect',
      browser: 'Other',
    }),
    ev({ at: 86_400_000, visitorKey: 'a2', path: '/swap' }), // next day
    ev({
      at: 0,
      type: 'event',
      eventName: 'x',
      path: '/ignored',
      visitorKey: 'a',
    }),
  ]

  it('counts visitors per day and page views per row', () => {
    const rows = stats.breakdown(events, 'page', 'verified')
    expect(rows[0]).toEqual({ key: '/swap', visitors: 2, pageViews: 3 })
    expect(rows[1]).toEqual({
      key: '/account/{account}',
      visitors: 1,
      pageViews: 1,
      normalized: true,
    })
    expect(rows.map((r) => r.key)).not.toContain('/ignored')
  })

  it('applies the trust filter', () => {
    expect(stats.breakdown(events, 'page', 'all')[0]?.visitors).toBe(3)
    expect(
      stats.breakdown(events, 'browser', 'verified').map((r) => r.key),
    ).toEqual(['Chrome'])
    expect(
      stats.breakdown(events, 'browser', 'all').map((r) => r.key),
    ).toContain('Other')
  })

  it('calls missing referrers Direct and skips unknown countries', () => {
    expect(
      stats.breakdown(events, 'referrer', 'verified').map((r) => r.key),
    ).toEqual(['Direct', 'google.com'])
    expect(
      stats.breakdown(events, 'country', 'verified').map((r) => r.key),
    ).toEqual(['US'])
  })

  it('keeps the top ten', () => {
    const many = Array.from({ length: 15 }, (_, i) =>
      ev({ at: 0, visitorKey: `v${i}`, path: `/p${i}` }),
    )
    expect(stats.breakdown(many, 'page', 'verified')).toHaveLength(10)
  })
})

describe('custom events', () => {
  const r = { from: '2026-12-01', to: '2026-12-02' }
  const e = (
    at: number,
    name: string,
    key = 'a',
    trust: 'verified' | 'suspect' = 'verified',
  ) => ev({ at, type: 'event', eventName: name, visitorKey: key, trust })

  it('counts, ranks, shares and trends by day', () => {
    const rows = stats.customEvents(
      [
        e(0, 'swap'),
        e(MIN, 'swap'),
        e(0, 'swap', 'b'),
        e(86_400_000, 'swap'),
        e(5 * MIN, 'connect'),
        ev({ at: 0 }),
      ],
      r,
      'verified',
    )
    expect(rows.map((x) => x.name)).toEqual(['swap', 'connect'])
    expect(rows[0]).toMatchObject({
      count: 4,
      uniqueVisitors: 3,
      trend: [3, 1],
      sharePct: 80,
    })
    expect(rows[1]?.sharePct).toBe(20)
    expect(rows[0]?.lastSeen).toBe(new Date(D1 + 86_400_000).toISOString())
  })

  it('hides suspect events unless asked', () => {
    const events = [e(0, 'swap'), e(0, 'swap', 'bot', 'suspect')]
    expect(stats.customEvents(events, r, 'verified')[0]?.count).toBe(1)
    expect(stats.customEvents(events, r, 'all')[0]?.count).toBe(2)
  })

  it('is empty without custom events', () => {
    expect(stats.customEvents([ev({ at: 0 })], r, 'all')).toEqual([])
  })
})
