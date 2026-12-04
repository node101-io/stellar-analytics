import { describe, expect, it } from 'vitest'
import {
  AddSiteInput,
  BreakdownRow,
  CustomEventName,
  Hostname,
  IngestEvent,
  Site,
  StatsQuery,
  StatsSummary,
  TimeseriesPoint,
} from './index'

const G = 'GBZXN7PIRZGNMHGA7MUUUF4GWPY5AYPV6LY4UV2GL6VJGIQRXFDNMADI'

describe('Hostname', () => {
  it('accepts and lowercases valid hostnames', () => {
    expect(Hostname.parse('Aquila.Finance')).toBe('aquila.finance')
    expect(Hostname.parse('app.aquila.finance')).toBe('app.aquila.finance')
  })
  it.each([
    'https://aquila.finance',
    'aquila.finance/path',
    'localhost',
    'a b.com',
    '-x.com',
    '',
  ])('rejects %j', (v) => {
    expect(Hostname.safeParse(v).success).toBe(false)
  })
})

describe('AddSiteInput', () => {
  it('trims the optional name', () => {
    expect(
      AddSiteInput.parse({ domain: 'aquila.finance', name: '  Main  ' }).name,
    ).toBe('Main')
  })
})

describe('Site', () => {
  it('requires a st_ site key', () => {
    const base = {
      id: 's1',
      domain: 'aquila.finance',
      name: null,
      status: 'verified',
      createdAt: '2026-12-01',
      verificationToken: 't',
      firstEventAt: null,
      storedEvents: 0,
    }
    expect(Site.safeParse({ ...base, key: 'st_7Kq2Xm' }).success).toBe(true)
    expect(
      Site.safeParse({ ...base, key: 'st_7Kq2Xm', storedEvents: -1 }).success,
    ).toBe(false)
    expect(Site.safeParse({ ...base, key: '7Kq2Xm' }).success).toBe(false)
  })
})

describe('StatsQuery', () => {
  it('rejects an inverted range', () => {
    const q = {
      siteId: 's',
      from: '2026-12-05',
      to: '2026-12-01',
      trust: 'verified',
    }
    expect(StatsQuery.safeParse(q).success).toBe(false)
    expect(
      StatsQuery.safeParse({ ...q, from: '2026-12-01', to: '2026-12-05' })
        .success,
    ).toBe(true)
  })
  it('rejects malformed dates and unknown trust filters', () => {
    expect(
      StatsQuery.safeParse({
        siteId: 's',
        from: '12/01/2026',
        to: '2026-12-05',
        trust: 'verified',
      }).success,
    ).toBe(false)
    expect(
      StatsQuery.safeParse({
        siteId: 's',
        from: '2026-12-01',
        to: '2026-12-05',
        trust: 'suspect',
      }).success,
    ).toBe(false)
  })
})

describe('stats shapes', () => {
  it('validates a summary and bounds percentages', () => {
    const metrics = {
      pageViews: 10,
      uniqueVisitors: 4,
      visits: 5,
      bounceRate: 40,
      avgSessionSeconds: 90,
    }
    const ok = {
      current: metrics,
      previous: null,
      uniqueVisitorsMode: 'avg-daily',
      suspect: { pageViews: 1, verifiedPageViews: 9, sharePct: 10 },
    }
    expect(StatsSummary.safeParse(ok).success).toBe(true)
    expect(
      StatsSummary.safeParse({
        ...ok,
        current: { ...metrics, bounceRate: 140 },
      }).success,
    ).toBe(false)
  })
  it('validates timeseries points', () => {
    expect(
      TimeseriesPoint.safeParse({
        date: '2026-12-01',
        pageViews: 1,
        suspectPageViews: 0,
        uniqueVisitors: 1,
        visits: 1,
        bounceRate: 40,
        avgSessionSeconds: 90,
      }).success,
    ).toBe(true)
    expect(
      TimeseriesPoint.safeParse({
        date: '2026-12-01',
        pageViews: -1,
        suspectPageViews: 0,
        uniqueVisitors: 1,
        visits: 1,
        bounceRate: 40,
        avgSessionSeconds: 90,
      }).success,
    ).toBe(false)
    // bounce rate must stay within 0..100
    expect(
      TimeseriesPoint.safeParse({
        date: '2026-12-01',
        pageViews: 1,
        suspectPageViews: 0,
        uniqueVisitors: 1,
        visits: 1,
        bounceRate: 140,
        avgSessionSeconds: 90,
      }).success,
    ).toBe(false)
  })
  it('breakdown rows carry no personal fields', () => {
    const parsed = BreakdownRow.parse({
      key: '/account/{account}',
      visitors: 3,
      pageViews: 4,
      normalized: true,
    })
    expect(Object.keys(parsed).sort()).toEqual([
      'key',
      'normalized',
      'pageViews',
      'visitors',
    ])
  })
})

describe('CustomEventName', () => {
  it('accepts normal names', () => {
    expect(CustomEventName.safeParse('wallet_connect_click').success).toBe(true)
    expect(CustomEventName.safeParse('swap.completed').success).toBe(true)
  })
  it('rejects spaces, empty, and over 64 chars', () => {
    expect(CustomEventName.safeParse('has space').success).toBe(false)
    expect(CustomEventName.safeParse('').success).toBe(false)
    expect(CustomEventName.safeParse('a'.repeat(65)).success).toBe(false)
  })
  it('rejects names shaped like Stellar addresses', () => {
    expect(CustomEventName.safeParse(G).success).toBe(false)
    expect(CustomEventName.safeParse(`connect_${G}`).success).toBe(false)
  })
})

describe('IngestEvent', () => {
  it('accepts a pageview and a custom event', () => {
    expect(
      IngestEvent.safeParse({
        site: 'st_7Kq2Xm',
        type: 'pageview',
        url: 'https://aquila.finance/swap',
      }).success,
    ).toBe(true)
    expect(
      IngestEvent.safeParse({
        site: 'st_7Kq2Xm',
        type: 'event',
        url: '/',
        name: 'swap_completed',
      }).success,
    ).toBe(true)
  })
  it('rejects a bad site key and an address as event name', () => {
    expect(
      IngestEvent.safeParse({ site: 'nope', type: 'pageview', url: '/' })
        .success,
    ).toBe(false)
    expect(
      IngestEvent.safeParse({
        site: 'st_7Kq2Xm',
        type: 'event',
        url: '/',
        name: G,
      }).success,
    ).toBe(false)
  })
})
