import type {
  AddSiteInput,
  BreakdownQuery,
  BreakdownRow as BreakdownRowType,
  CustomEventRow as CustomEventRowType,
  Member as MemberType,
  Site as SiteType,
  StatsQuery,
  StatsSummary as StatsSummaryType,
  Tenant as TenantType,
  TimeseriesPoint as TimeseriesPointType,
  VerifyResult as VerifyResultType,
} from '@n101/schemas'
import {
  BreakdownRow,
  CustomEventRow,
  Member,
  Site,
  StatsSummary,
  Tenant,
  TimeseriesPoint,
  VerifyResult,
} from '@n101/schemas'
import { z } from 'zod'
import type { AnalyticsRepository } from '../repository'

export interface ApiRepositoryOptions {
  /** Origin of the ingest service, e.g. http://localhost:8787 */
  baseUrl: string
  /** Bearer token that identifies the tenant. Real sign-in is post-MVP. */
  token: string
  /** Refresh interval for statistics, ms. Default 15 s. */
  refreshMs?: number
  /** Injected in tests. */
  fetch?: typeof fetch
}

/** A failed call, with the message the service gave (or a plain one). */
export class ApiError extends Error {
  readonly status: number
  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

const TenantResponse = z.object({
  tenant: Tenant,
  members: z.array(Member),
})

/**
 * Phase 2 data source: the ingest service's query API. Every response is parsed
 * with the shared Zod schemas, so a service that drifts fails loudly here
 * instead of rendering wrong numbers.
 */
export class ApiRepository implements AnalyticsRepository {
  readonly id = 'api'
  readonly refreshMs: number
  private readonly baseUrl: string
  private readonly token: string
  private readonly fetchImpl: typeof fetch

  constructor(opts: ApiRepositoryOptions) {
    this.baseUrl = opts.baseUrl.replace(/\/+$/, '')
    this.token = opts.token
    this.refreshMs = opts.refreshMs ?? 15_000
    this.fetchImpl = opts.fetch ?? ((...args) => fetch(...args))
  }

  private async call(path: string, init?: RequestInit): Promise<Response> {
    let res: Response
    try {
      res = await this.fetchImpl(`${this.baseUrl}/api${path}`, {
        ...init,
        headers: {
          authorization: `Bearer ${this.token}`,
          ...(init?.body ? { 'content-type': 'application/json' } : {}),
        },
      })
    } catch {
      throw new ApiError(
        `The analytics service is not reachable at ${this.baseUrl}.`,
        0,
      )
    }
    if (res.ok) return res
    let message = `The analytics service answered ${res.status}.`
    try {
      const body = (await res.json()) as { error?: unknown }
      if (typeof body.error === 'string') message = body.error
    } catch {
      // keep the plain message
    }
    throw new ApiError(message, res.status)
  }

  private async get<T>(path: string, schema: z.ZodType<T>): Promise<T> {
    return schema.parse(await (await this.call(path)).json())
  }

  private static range(q: StatsQuery): string {
    return new URLSearchParams({
      from: q.from,
      to: q.to,
      trust: q.trust,
    }).toString()
  }

  private static site(id: string): string {
    return `/sites/${encodeURIComponent(id)}`
  }

  // ---- sites ----

  listSites(): Promise<SiteType[]> {
    return this.get('/sites', z.array(Site))
  }

  async getSite(siteId: string): Promise<SiteType | null> {
    try {
      return await this.get(ApiRepository.site(siteId), Site)
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) return null
      throw err
    }
  }

  async addSite(input: AddSiteInput): Promise<SiteType> {
    const res = await this.call('/sites', {
      method: 'POST',
      body: JSON.stringify(input),
    })
    return Site.parse(await res.json())
  }

  async verifySite(siteId: string): Promise<VerifyResultType> {
    const res = await this.call(`${ApiRepository.site(siteId)}/verify`, {
      method: 'POST',
    })
    return VerifyResult.parse(await res.json())
  }

  getSiteSparkline(siteId: string): Promise<number[]> {
    return this.get(
      `${ApiRepository.site(siteId)}/sparkline`,
      z.array(z.number().nonnegative()),
    )
  }

  // ---- stats ----

  getSummary(query: StatsQuery): Promise<StatsSummaryType> {
    return this.get(
      `${ApiRepository.site(query.siteId)}/summary?${ApiRepository.range(query)}`,
      StatsSummary,
    )
  }

  getTimeseries(query: StatsQuery): Promise<TimeseriesPointType[]> {
    return this.get(
      `${ApiRepository.site(query.siteId)}/timeseries?${ApiRepository.range(query)}`,
      z.array(TimeseriesPoint),
    )
  }

  getBreakdown(query: BreakdownQuery): Promise<BreakdownRowType[]> {
    return this.get(
      `${ApiRepository.site(query.siteId)}/breakdown?${ApiRepository.range(query)}&dimension=${query.dimension}`,
      z.array(BreakdownRow),
    )
  }

  listEvents(query: StatsQuery): Promise<CustomEventRowType[]> {
    return this.get(
      `${ApiRepository.site(query.siteId)}/events?${ApiRepository.range(query)}`,
      z.array(CustomEventRow),
    )
  }

  // ---- tenant ----

  getTenant(): Promise<{ tenant: TenantType; members: MemberType[] }> {
    return this.get('/tenant', TenantResponse)
  }
}
