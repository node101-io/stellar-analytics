import type {
  Member,
  Role,
  SiteStatus,
  Tenant,
  TrustClass,
} from '@n101/schemas'

/**
 * Storage sits behind this interface (CLAUDE.md): SQLite now, something else
 * later. Everything is async so a remote database can implement it.
 *
 * There is deliberately no field for an IP address or a raw user agent.
 */

export interface TenantRecord extends Tenant {
  members: Member[]
}

export interface SiteRecord {
  id: string
  tenantId: string
  key: string
  domain: string
  name: string | null
  status: SiteStatus
  /** YYYY-MM-DD */
  createdAt: string
  verificationToken: string
  /** Epoch ms of the first stored event, null if none. */
  firstEventAt: number | null
  storedEvents: number
}

export type NewSite = Omit<SiteRecord, 'firstEventAt' | 'storedEvents'>

/** One row of the events table (docs/PRIVACY.md, "What each phase stores"). */
export interface StoredEvent {
  siteId: string
  /** Epoch ms, taken from the server clock. */
  ts: number
  type: 'pageview' | 'event'
  /** Normalized, never the raw URL. */
  path: string
  /** Domain only, null for direct or internal. */
  referrerDomain: string | null
  /** Two letters or null. */
  country: string | null
  browser: string
  os: string
  device: string
  utmSource: string | null
  utmMedium: string | null
  utmCampaign: string | null
  /** Daily HMAC. */
  visitorKey: string
  trust: TrustClass
  eventName: string | null
}

export interface NewTenant {
  id: string
  name: string
  /** SHA-256 of the API token. The token itself is never stored. */
  tokenHash: string
  members: { id: string; name: string; email: string; role: Role }[]
}

export interface Storage {
  // tenants
  tenantCount: () => Promise<number>
  createTenant: (t: NewTenant) => Promise<void>
  tenantByTokenHash: (hash: string) => Promise<TenantRecord | null>

  // sites (always scoped by tenant, except the public lookup by key)
  listSites: (tenantId: string) => Promise<SiteRecord[]>
  getSite: (tenantId: string, siteId: string) => Promise<SiteRecord | null>
  siteByKey: (key: string) => Promise<SiteRecord | null>
  addSite: (site: NewSite) => Promise<SiteRecord>
  setSiteStatus: (siteId: string, status: SiteStatus) => Promise<void>

  // events
  insertEvent: (e: StoredEvent) => Promise<void>
  /** Events with fromMs <= ts < toMs, oldest first. */
  eventsInRange: (
    siteId: string,
    fromMs: number,
    toMs: number,
  ) => Promise<StoredEvent[]>

  // daily salts
  /** The salt for a UTC day (YYYY-MM-DD), created on first use. */
  getOrCreateSalt: (day: string, make: () => string) => Promise<string>
  /** Delete every salt of an earlier day. */
  pruneSalts: (today: string) => Promise<void>

  close: () => void
}
