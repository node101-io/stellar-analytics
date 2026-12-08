import type {
  AddSiteInput,
  BreakdownQuery,
  BreakdownRow,
  CustomEventRow,
  Member,
  Site,
  StatsQuery,
  StatsSummary,
  Tenant,
  TimeseriesPoint,
  VerifyResult,
} from '@n101/schemas'
import { verifyRecord } from '@n101/schemas'
import { addDays, previousRange, toIsoDate } from '#/lib/date-range'
import type { AnalyticsRepository } from '../repository'
import type { SiteProfile } from './fixtures'
import { MOCK_MEMBERS, MOCK_TENANT, PROFILES, fixtureSites } from './fixtures'
import {
  aggregate,
  breakdown,
  customEvents,
  daysFor,
  storedEventCount,
  suspectShare,
  timeseries,
} from './generate'
import { fakeAlnum, rngFor } from './prng'
import type { MockStore } from './store'
import { createMockStore } from './store'

export interface MockRepositoryOptions {
  store?: MockStore
  /** Clock. Injected so tests are deterministic. */
  now?: () => Date
  /** Base latency in ms. Default 300. Tests pass 0. */
  latencyMs?: number
  /** Latency under the "slow" scenario. Default 3000. */
  slowMs?: number
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

export class MockRepository implements AnalyticsRepository {
  readonly id = 'mock'
  readonly liveActions = false
  readonly store: MockStore
  private readonly now: () => Date
  private readonly latencyMs: number
  private readonly slowMs: number

  constructor(opts: MockRepositoryOptions = {}) {
    this.store = opts.store ?? createMockStore()
    this.now = opts.now ?? (() => new Date())
    this.latencyMs = opts.latencyMs ?? 300
    this.slowMs = opts.slowMs ?? 3000
  }

  // ---- plumbing ----

  /** Site metadata is always quick. Only statistics are slow under the "slow" scenario. */
  private async delay(kind: 'meta' | 'data' = 'meta'): Promise<void> {
    const ms =
      kind === 'data' && this.store.read().scenario === 'slow'
        ? this.slowMs
        : this.latencyMs
    if (ms > 0) await sleep(ms)
  }

  /** Data calls fail under the "error" scenario. The site list stays up so pages still frame. */
  private async data<T>(fn: () => T): Promise<T> {
    await this.delay('data')
    if (this.store.read().scenario === 'error') {
      throw new Error(
        'Mock scenario "error": the analytics service did not respond.',
      )
    }
    return fn()
  }

  private allSites(): Site[] {
    const s = this.store.read()
    const verified = new Set(s.verified)
    const today = toIsoDate(this.now())
    return [...fixtureSites(s.scenario), ...s.sites].map((site) => {
      const profile = PROFILES[site.key]
      const stored =
        site.firstEventAt !== null && profile
          ? this.storedFor(site.key, profile, today)
          : 0
      return {
        ...site,
        storedEvents: stored,
        status: verified.has(site.id) ? ('verified' as const) : site.status,
      }
    })
  }

  private readonly stored = new Map<string, number>()
  private storedFor(key: string, profile: SiteProfile, today: string): number {
    const cacheKey = `${key}:${today}`
    let n = this.stored.get(cacheKey)
    if (n === undefined) {
      n = storedEventCount(key, profile, today)
      this.stored.set(cacheKey, n)
    }
    return n
  }

  private siteById(id: string): Site | undefined {
    return this.allSites().find((s) => s.id === id)
  }

  private requireSite(id: string): Site {
    const site = this.siteById(id)
    if (!site) throw new Error(`Unknown site: ${id}`)
    return site
  }

  /** Days with data for a site. Sites without events (or no profile) yield zeros. */
  private daysFor(q: { siteId: string; from: string; to: string }) {
    const site = this.requireSite(q.siteId)
    const hasData =
      site.firstEventAt !== null && PROFILES[site.key] !== undefined
    return {
      site,
      days: daysFor(site.key, hasData ? PROFILES[site.key] : undefined, {
        from: q.from,
        to: q.to,
      }),
    }
  }

  // ---- sites ----

  async listSites(): Promise<Site[]> {
    await this.delay()
    return this.allSites()
  }

  async getSite(siteId: string): Promise<Site | null> {
    await this.delay()
    return this.siteById(siteId) ?? null
  }

  async addSite(input: AddSiteInput): Promise<Site> {
    await this.delay()
    const existing = this.allSites().find((s) => s.domain === input.domain)
    if (existing) return existing
    const rng = rngFor('site', input.domain)
    const site: Site = {
      id: `s_${fakeAlnum(rng, 8)}`,
      key: `st_${fakeAlnum(rng, 6)}`,
      domain: input.domain,
      name: input.name?.trim() ? input.name.trim() : null,
      status: 'pending',
      createdAt: toIsoDate(this.now()),
      verificationToken: fakeAlnum(rng, 14),
      firstEventAt: null,
      storedEvents: 0,
    }
    this.store.update((s) => ({ ...s, sites: [...s.sites, site] }))
    return site
  }

  async verifySite(siteId: string): Promise<VerifyResult> {
    await this.delay()
    const site = this.requireSite(siteId)
    const attempts = (this.store.read().attempts[siteId] ?? 0) + 1
    // Demo behaviour: DNS "propagates" by the second check.
    const found = site.status === 'verified' || attempts >= 2
    this.store.update((s) => ({
      ...s,
      attempts: { ...s.attempts, [siteId]: attempts },
      verified:
        found && !s.verified.includes(siteId)
          ? [...s.verified, siteId]
          : s.verified,
    }))
    return {
      status: found ? 'verified' : 'pending',
      checkedAt: this.now().toISOString(),
      record: verifyRecord(site.domain, site.verificationToken),
    }
  }

  async getSiteSparkline(siteId: string): Promise<number[]> {
    return this.data(() => {
      const to = toIsoDate(this.now())
      const { days } = this.daysFor({ siteId, from: addDays(to, -6), to })
      return days.map((d) => d.verified.visitors)
    })
  }

  // ---- stats ----

  async getSummary(q: StatsQuery): Promise<StatsSummary> {
    return this.data(() => {
      const { days } = this.daysFor(q)
      const prev = previousRange(q)
      const { days: prevDays } = this.daysFor({ siteId: q.siteId, ...prev })
      const share = suspectShare(days)
      const current = aggregate(days, q.trust)
      const previous = prevDays.some((d) => d.verified.pageViews > 0)
        ? aggregate(prevDays, q.trust)
        : null
      return {
        current,
        previous,
        uniqueVisitorsMode: days.length === 1 ? 'daily' : 'avg-daily',
        suspect: {
          pageViews: share.suspect,
          verifiedPageViews: share.verified,
          sharePct: share.sharePct,
        },
      }
    })
  }

  async getTimeseries(q: StatsQuery): Promise<TimeseriesPoint[]> {
    return this.data(() => timeseries(this.daysFor(q).days))
  }

  async getBreakdown(q: BreakdownQuery): Promise<BreakdownRow[]> {
    return this.data(() => {
      const { site, days } = this.daysFor(q)
      return breakdown(site.key, days, q.dimension, q.trust)
    })
  }

  async listEvents(q: StatsQuery): Promise<CustomEventRow[]> {
    return this.data(() => {
      const { site, days } = this.daysFor(q)
      if (days.every((d) => d.verified.visitors === 0)) return []
      return customEvents(
        site.key,
        days,
        { from: q.from, to: q.to },
        q.trust,
        this.now(),
      )
    })
  }

  // ---- tenant ----

  async getTenant(): Promise<{ tenant: Tenant; members: Member[] }> {
    await this.delay()
    const profile = this.store.read().profile
    if (profile) {
      return {
        tenant: { id: 't_new', name: profile.org },
        members: [
          {
            id: 'u_new',
            name: profile.name,
            email: profile.email,
            role: 'owner',
            status: 'active',
          },
        ],
      }
    }
    return { tenant: MOCK_TENANT, members: MOCK_MEMBERS }
  }

  // ---- changes: not available in the demo (the screens show a "Demo:" note) ----

  private unavailable(): never {
    throw new Error('Not available in the demo.')
  }
  inviteMember(): Promise<never> {
    return Promise.resolve().then(() => this.unavailable())
  }
  resendInvite(): Promise<never> {
    return Promise.resolve().then(() => this.unavailable())
  }
  changeRole(): Promise<never> {
    return Promise.resolve().then(() => this.unavailable())
  }
  removeMember(): Promise<never> {
    return Promise.resolve().then(() => this.unavailable())
  }
  regenerateSiteKey(): Promise<never> {
    return Promise.resolve().then(() => this.unavailable())
  }
  deleteSite(): Promise<never> {
    return Promise.resolve().then(() => this.unavailable())
  }
  eraseData(): Promise<never> {
    return Promise.resolve().then(() => this.unavailable())
  }
  deleteOrganization(): Promise<never> {
    return Promise.resolve().then(() => this.unavailable())
  }
}
