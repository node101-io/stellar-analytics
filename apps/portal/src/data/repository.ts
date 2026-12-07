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

/**
 * The only way components get data. `MockRepository` serves phase 1;
 * `ApiRepository` replaces it in phase 2 (selected by VITE_DATA_SOURCE).
 * Components never import mock data directly.
 */
export interface AnalyticsRepository {
  /** Stable id, used in query keys so switching sources never mixes caches. */
  readonly id: string
  /**
   * How often statistics should refresh while the tab is visible (ms). Leave
   * unset for sources that only change when the user acts (the mock).
   */
  readonly refreshMs?: number

  listSites: () => Promise<Site[]>
  getSite: (siteId: string) => Promise<Site | null>
  addSite: (input: AddSiteInput) => Promise<Site>
  /** Check the DNS TXT record. Returns the new status. */
  verifySite: (siteId: string) => Promise<VerifyResult>
  /** Last 7 days of verified unique visitors (one exact count per day), oldest first. */
  getSiteSparkline: (siteId: string) => Promise<number[]>

  getSummary: (query: StatsQuery) => Promise<StatsSummary>
  getTimeseries: (query: StatsQuery) => Promise<TimeseriesPoint[]>
  getBreakdown: (query: BreakdownQuery) => Promise<BreakdownRow[]>
  listEvents: (query: StatsQuery) => Promise<CustomEventRow[]>

  getTenant: () => Promise<{ tenant: Tenant; members: Member[] }>
}
