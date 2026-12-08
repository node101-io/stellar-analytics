import type {
  AddSiteInput,
  BreakdownQuery,
  BreakdownRow as BreakdownRowType,
  CustomEventRow as CustomEventRowType,
  EraseInput,
  EraseResult as EraseResultType,
  InviteInput,
  InviteResult as InviteResultType,
  Member as MemberType,
  Role,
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
  EraseResult,
  InviteResult,
  Member,
  Site,
  StatsSummary,
  Tenant,
  TimeseriesPoint,
  VerifyResult,
} from '@n101/schemas'
import { z } from 'zod'
import type { AnalyticsRepository } from '../repository'
import { ApiError, createHttp } from './http'
import type { Http } from './http'

export { ApiError }

export interface ApiRepositoryOptions {
  /** Origin of the ingest service, e.g. http://localhost:8787 */
  baseUrl: string
  /** Called when a data request is refused because the session ended. */
  onUnauthorized?: () => void
  /** Refresh interval for statistics, ms. Default 15 s. */
  refreshMs?: number
  /** Injected in tests. */
  fetch?: typeof fetch
}

const TenantResponse = z.object({
  tenant: Tenant,
  members: z.array(Member),
})

/**
 * The ingest service's query API. Every response is parsed with the shared Zod
 * schemas, so a service that drifts fails loudly here instead of rendering
 * wrong numbers. The signed-in user comes from the session cookie.
 */
export class ApiRepository implements AnalyticsRepository {
  readonly id = 'api'
  readonly liveActions = true
  readonly refreshMs: number
  private readonly http: Http

  constructor(opts: ApiRepositoryOptions) {
    this.refreshMs = opts.refreshMs ?? 15_000
    this.http = createHttp({
      baseUrl: opts.baseUrl,
      ...(opts.onUnauthorized ? { onUnauthorized: opts.onUnauthorized } : {}),
      ...(opts.fetch ? { fetch: opts.fetch } : {}),
    })
  }

  private async get<T>(path: string, schema: z.ZodType<T>): Promise<T> {
    return schema.parse(await (await this.http.get(path)).json())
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
    return Site.parse(await (await this.http.post('/sites', input)).json())
  }

  async verifySite(siteId: string): Promise<VerifyResultType> {
    const res = await this.http.post(`${ApiRepository.site(siteId)}/verify`)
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

  // ---- changes ----

  async inviteMember(input: InviteInput): Promise<InviteResultType> {
    return InviteResult.parse(
      await (await this.http.post('/members/invites', input)).json(),
    )
  }

  async resendInvite(memberId: string): Promise<InviteResultType> {
    return InviteResult.parse(
      await (
        await this.http.post(`/members/${encodeURIComponent(memberId)}/resend`)
      ).json(),
    )
  }

  async changeRole(memberId: string, role: Role): Promise<MemberType> {
    const res = await this.http.patch(
      `/members/${encodeURIComponent(memberId)}`,
      { role },
    )
    return Member.parse(await res.json())
  }

  async removeMember(memberId: string): Promise<void> {
    await this.http.del(`/members/${encodeURIComponent(memberId)}`)
  }

  async regenerateSiteKey(siteId: string): Promise<SiteType> {
    const res = await this.http.post(
      `${ApiRepository.site(siteId)}/regenerate-key`,
    )
    return Site.parse(await res.json())
  }

  async deleteSite(siteId: string, confirm: string): Promise<void> {
    await this.http.del(ApiRepository.site(siteId), { confirm })
  }

  async eraseData(siteId: string, input: EraseInput): Promise<EraseResultType> {
    const res = await this.http.post(
      `${ApiRepository.site(siteId)}/erase`,
      input,
    )
    return EraseResult.parse(await res.json())
  }

  async deleteOrganization(confirm: string): Promise<void> {
    await this.http.del('/tenant', { confirm })
  }
}
