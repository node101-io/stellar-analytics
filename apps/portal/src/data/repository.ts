import type {
  AddSiteInput,
  EraseInput,
  EraseResult,
  InviteInput,
  InviteResult,
  Role,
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
  /**
   * True when changes to the team, the site key and the stored data really
   * happen. The mock says false: those screens then end with a "Demo:" note.
   */
  readonly liveActions: boolean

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

  // ---- changes (owners only; the server checks) ----
  inviteMember: (input: InviteInput) => Promise<InviteResult>
  resendInvite: (memberId: string) => Promise<InviteResult>
  changeRole: (memberId: string, role: Role) => Promise<Member>
  /** Removes a member, or cancels a pending invite. */
  removeMember: (memberId: string) => Promise<void>
  /** New site key. The old one stops reporting at once. */
  regenerateSiteKey: (siteId: string) => Promise<Site>
  /** `confirm` repeats the domain. */
  deleteSite: (siteId: string, confirm: string) => Promise<void>
  eraseData: (siteId: string, input: EraseInput) => Promise<EraseResult>
  /** `confirm` repeats the organization name. */
  deleteOrganization: (confirm: string) => Promise<void>
}
