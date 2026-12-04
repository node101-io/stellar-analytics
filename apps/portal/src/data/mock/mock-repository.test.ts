import { containsStrkey } from '@n101/path-rules'
import {
  BreakdownRow,
  CustomEventRow,
  Site,
  StatsSummary,
  TimeseriesPoint,
} from '@n101/schemas'
import { describe, expect, it } from 'vitest'
import { MockRepository } from './mock-repository'
import { createMockStore } from './store'
import type { MockScenario } from './store'

const NOW = new Date('2026-12-04T15:30:00.000Z')
const q = {
  siteId: 's_aquila',
  from: '2026-11-28',
  to: '2026-12-04',
  trust: 'verified' as const,
}

function repo(scenario: MockScenario = 'default') {
  const store = createMockStore()
  store.update((s) => ({ ...s, scenario }))
  return new MockRepository({ store, now: () => NOW, latencyMs: 0, slowMs: 0 })
}

describe('MockRepository: determinism', () => {
  it('returns identical data for identical queries, across instances', async () => {
    const a = await repo().getSummary(q)
    const b = await repo().getSummary(q)
    expect(a).toEqual(b)
    expect(await repo().getBreakdown({ ...q, dimension: 'page' })).toEqual(
      await repo().getBreakdown({ ...q, dimension: 'page' }),
    )
  })
  it('gives a day the same numbers whatever range it is asked in', async () => {
    const r = repo()
    const week = await r.getTimeseries(q)
    const day = await r.getTimeseries({
      ...q,
      from: '2026-12-01',
      to: '2026-12-01',
    })
    expect(week.find((p) => p.date === '2026-12-01')).toEqual(day[0])
  })
  it('differs between sites', async () => {
    const r = repo()
    const a = await r.getSummary(q)
    const b = await r.getSummary({ ...q, siteId: 's_aquila_app' })
    expect(a.current.pageViews).not.toBe(b.current.pageViews)
  })
})

describe('MockRepository: output validates against the shared schemas', () => {
  it('sites, summary, timeseries, breakdowns and events all parse', async () => {
    const r = repo()
    for (const s of await r.listSites())
      expect(Site.safeParse(s).success).toBe(true)
    expect(StatsSummary.safeParse(await r.getSummary(q)).success).toBe(true)
    for (const p of await r.getTimeseries(q))
      expect(TimeseriesPoint.safeParse(p).success).toBe(true)
    for (const dim of [
      'page',
      'referrer',
      'country',
      'browser',
      'os',
      'device',
    ] as const) {
      const rows = await r.getBreakdown({ ...q, dimension: dim })
      expect(rows.length).toBeGreaterThan(0)
      for (const row of rows)
        expect(BreakdownRow.safeParse(row).success).toBe(true)
    }
    const events = await r.listEvents(q)
    expect(events.length).toBeGreaterThan(0)
    for (const e of events)
      expect(CustomEventRow.safeParse(e).success).toBe(true)
  })
})

describe('MockRepository: privacy properties of generated data', () => {
  it('pages are normalized: no address, hash or raw id ever appears', async () => {
    const rows = await repo().getBreakdown({
      ...q,
      from: '2026-10-01',
      dimension: 'page',
    })
    const keys = rows.map((r) => r.key)
    expect(keys).toContain('/account/{account}')
    expect(keys).toContain('/tx/{hash}')
    expect(keys).toContain('/pool/{id}')
    for (const k of keys) {
      expect(containsStrkey(k)).toBe(false)
      expect(k).not.toMatch(/[0-9a-f]{32,}/)
      expect(k).not.toContain('?')
    }
    expect(rows.find((r) => r.key === '/account/{account}')?.normalized).toBe(
      true,
    )
    expect(rows.find((r) => r.key === '/swap')?.normalized).toBeUndefined()
  })
  it('countries are 2-letter codes only', async () => {
    const rows = await repo().getBreakdown({ ...q, dimension: 'country' })
    for (const r of rows) expect(r.key).toMatch(/^[A-Z]{2}$/)
  })
})

describe('MockRepository: metrics semantics', () => {
  it('includes suspect traffic only when asked, and always reports the share', async () => {
    const r = repo()
    const verified = await r.getSummary(q)
    const all = await r.getSummary({ ...q, trust: 'all' })
    expect(all.current.pageViews).toBeGreaterThan(verified.current.pageViews)
    expect(all.suspect).toEqual(verified.suspect)
    expect(verified.suspect.sharePct).toBeGreaterThan(0)
    expect(verified.suspect.sharePct).toBeLessThan(40)
    expect(all.current.bounceRate).toBeGreaterThan(verified.current.bounceRate)
  })
  it('unique visitors are exact for one day and a daily average for longer ranges', async () => {
    const r = repo()
    const one = await r.getSummary({
      ...q,
      from: '2026-12-01',
      to: '2026-12-01',
    })
    expect(one.uniqueVisitorsMode).toBe('daily')
    const series = await r.getTimeseries(q)
    const week = await r.getSummary(q)
    expect(week.uniqueVisitorsMode).toBe('avg-daily')
    const avg = Math.round(
      series.reduce((a, p) => a + p.uniqueVisitors, 0) / series.length,
    )
    expect(week.current.uniqueVisitors).toBe(avg)
  })
  it('compares with the previous period', async () => {
    const s = await repo().getSummary(q)
    expect(s.previous).not.toBeNull()
  })
  it('sparkline is 7 daily points', async () => {
    expect(await repo().getSiteSparkline('s_aquila')).toHaveLength(7)
  })
})

describe('MockRepository: scenarios', () => {
  it('new-account has no sites', async () => {
    expect(await repo('new-account').listSites()).toEqual([])
  })
  it('empty has sites but no events', async () => {
    const r = repo('empty')
    const sites = await r.listSites()
    expect(sites.length).toBeGreaterThan(0)
    expect(sites.every((s) => s.firstEventAt === null)).toBe(true)
    const s = await r.getSummary(q)
    expect(s.current.pageViews).toBe(0)
    expect(s.previous).toBeNull()
    expect(await r.listEvents(q)).toEqual([])
  })
  it('error fails data calls but keeps the site list available', async () => {
    const r = repo('error')
    expect((await r.listSites()).length).toBeGreaterThan(0)
    await expect(r.getSummary(q)).rejects.toThrow(/did not respond/)
    await expect(r.getTimeseries(q)).rejects.toThrow()
    await expect(r.listEvents(q)).rejects.toThrow()
  })
})

describe('MockRepository: adding and verifying sites', () => {
  it('adds a pending site, is idempotent per domain, and persists in the store', async () => {
    const r = repo()
    const a = await r.addSite({ domain: 'example.org', name: ' Example ' })
    expect(a.status).toBe('pending')
    expect(a.name).toBe('Example')
    expect(a.key).toMatch(/^st_[A-Za-z0-9]{6}$/)
    const again = await r.addSite({ domain: 'example.org' })
    expect(again.id).toBe(a.id)
    expect(
      (await r.listSites()).filter((s) => s.domain === 'example.org'),
    ).toHaveLength(1)
  })
  it('keys are stable for a domain', async () => {
    const a = await repo().addSite({ domain: 'stable.example' })
    const b = await repo().addSite({ domain: 'stable.example' })
    expect(a.key).toBe(b.key)
  })
  it('finds the DNS record on the second check', async () => {
    const r = repo()
    const site = await r.addSite({ domain: 'example.org' })
    const first = await r.verifySite(site.id)
    expect(first.status).toBe('pending')
    expect(first.record.name).toBe('_node101-verify.example.org')
    expect(first.record.value).toBe(`node101-verify=${site.verificationToken}`)
    const second = await r.verifySite(site.id)
    expect(second.status).toBe('verified')
    expect((await r.getSite(site.id))?.status).toBe('verified')
  })
  it('a new site has no data until events arrive', async () => {
    const r = repo()
    const site = await r.addSite({ domain: 'example.org' })
    const s = await r.getSummary({ ...q, siteId: site.id })
    expect(s.current.pageViews).toBe(0)
  })
  it('throws for an unknown site', async () => {
    await expect(repo().getSummary({ ...q, siteId: 'nope' })).rejects.toThrow(
      /Unknown site/,
    )
  })
})

describe('MockRepository: events', () => {
  it('never reports an event from the future', async () => {
    for (const e of await repo().listEvents({
      ...q,
      from: '2026-12-04',
      to: '2026-12-04',
    })) {
      expect(new Date(e.lastSeen).getTime()).toBeLessThanOrEqual(NOW.getTime())
    }
  })
})

describe('MockRepository: stored events', () => {
  it('sites with traffic report how many events are stored; others report none', async () => {
    const sites = await repo().listSites()
    const by = Object.fromEntries(sites.map((s) => [s.id, s.storedEvents]))
    expect(by['s_aquila']).toBeGreaterThan(100_000)
    expect(by['s_aquila_app']).toBeGreaterThan(0)
    expect(by['s_aquila_app']).toBeLessThan(by['s_aquila'] ?? 0)
    expect(by['s_aquila_testnet']).toBe(0)
  })
  it('is deterministic and zero when nothing has been received', async () => {
    expect((await repo().listSites())[0]?.storedEvents).toBe(
      (await repo().listSites())[0]?.storedEvents,
    )
    for (const s of await repo('empty').listSites())
      expect(s.storedEvents).toBe(0)
  })
})

describe('MockRepository: tenant', () => {
  it('returns the tenant and members', async () => {
    const { tenant, members } = await repo().getTenant()
    expect(tenant.name).toBe('Aquila Finance')
    expect(members.some((m) => m.role === 'owner')).toBe(true)
  })
})
