import type { Role, SiteStatus, TrustClass } from '@n101/schemas'

/**
 * Storage sits behind this interface (CLAUDE.md): SQLite now, something else
 * later. Everything is async so a remote database can implement it.
 *
 * There is deliberately no field for an IP address or a raw user agent.
 */

// ---------- accounts ----------

export interface TenantRecord {
  id: string
  name: string
  /** YYYY-MM-DD */
  createdAt: string
}

export interface UserRecord {
  id: string
  tenantId: string
  name: string
  /** Lowercase. One account belongs to exactly one tenant. */
  email: string
  /** Opaque, starts with the algorithm name (see PasswordHasher). */
  passwordHash: string
  role: Role
  /** AES-GCM encrypted base32 secret, null until set up. */
  totpSecretEnc: string | null
  /** False until the first code was verified. */
  totpEnabled: boolean
  /** Time step of the last accepted code, so a code cannot be replayed. */
  totpLastStep: number | null
  /** Epoch ms */
  createdAt: number
}

export type NewUser = Omit<UserRecord, 'totpEnabled' | 'totpLastStep'>

export interface SessionRecord {
  /** SHA-256 of the cookie token. The token itself is never stored. */
  idHash: string
  userId: string
  tenantId: string
  createdAt: number
  expiresAt: number
}

/** A short-lived token that links the two steps of a login or setup. */
export interface ChallengeRecord {
  idHash: string
  userId: string
  kind: 'login' | 'setup'
  expiresAt: number
  attempts: number
}

export interface InviteRecord {
  id: string
  tenantId: string
  email: string
  role: Role
  tokenHash: string
  createdAt: number
  expiresAt: number
}

export interface AuditEntry {
  tenantId: string
  /** Who did it. Null for system actions. */
  userId: string | null
  action: string
  /** Non-personal facts only: ids, counts, scopes. */
  detail: Record<string, string | number | null>
  ts: number
}

// ---------- sites and events ----------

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

export interface Storage {
  // tenants
  /** True when at least one account exists. */
  hasUsers: () => Promise<boolean>
  createTenant: (t: {
    id: string
    name: string
    createdAt: string
  }) => Promise<void>
  getTenant: (id: string) => Promise<TenantRecord | null>
  /** Everything of the tenant: sites, events, accounts, invites, sessions. */
  deleteTenant: (id: string) => Promise<void>
  /** Removes a tenant that has no accounts, sites or invites (an abandoned sign-up). */
  deleteTenantIfEmpty: (id: string) => Promise<void>

  // users
  createUser: (u: NewUser) => Promise<void>
  userByEmail: (email: string) => Promise<UserRecord | null>
  userById: (id: string) => Promise<UserRecord | null>
  listUsers: (tenantId: string) => Promise<UserRecord[]>
  countOwners: (tenantId: string) => Promise<number>
  setUserRole: (userId: string, role: Role) => Promise<void>
  setTotpSecret: (userId: string, secretEnc: string) => Promise<void>
  /** Marks setup finished and records the step of the first accepted code. */
  enableTotp: (userId: string, step: number) => Promise<void>
  setTotpLastStep: (userId: string, step: number) => Promise<void>
  /** Also removes the user's sessions, challenges and recovery codes. */
  deleteUser: (userId: string) => Promise<void>
  /** Accounts that never finished two-factor setup. Their tenant goes too when it has no sites and no other account. */
  deleteUnfinishedUsers: (olderThanMs: number) => Promise<void>

  // recovery codes
  replaceRecoveryCodes: (userId: string, hashes: string[]) => Promise<void>
  /** True if the code existed; it is then spent. */
  consumeRecoveryCode: (userId: string, hash: string) => Promise<boolean>

  // sessions
  createSession: (s: SessionRecord) => Promise<void>
  sessionByHash: (
    idHash: string,
    nowMs: number,
  ) => Promise<SessionRecord | null>
  deleteSession: (idHash: string) => Promise<void>
  deleteUserSessions: (userId: string) => Promise<void>

  // challenges
  createChallenge: (c: ChallengeRecord) => Promise<void>
  challengeByHash: (
    idHash: string,
    nowMs: number,
  ) => Promise<ChallengeRecord | null>
  /** Returns the new number of attempts. */
  bumpChallenge: (idHash: string) => Promise<number>
  deleteChallenge: (idHash: string) => Promise<void>

  // invites
  createInvite: (i: InviteRecord) => Promise<void>
  inviteByTokenHash: (
    tokenHash: string,
    nowMs: number,
  ) => Promise<InviteRecord | null>
  inviteById: (tenantId: string, id: string) => Promise<InviteRecord | null>
  listInvites: (tenantId: string, nowMs: number) => Promise<InviteRecord[]>
  inviteByEmail: (
    tenantId: string,
    email: string,
  ) => Promise<InviteRecord | null>
  replaceInviteToken: (
    id: string,
    tokenHash: string,
    expiresAt: number,
  ) => Promise<void>
  deleteInvite: (id: string) => Promise<void>

  // sites (always scoped by tenant, except the public lookup by key)
  listSites: (tenantId: string) => Promise<SiteRecord[]>
  getSite: (tenantId: string, siteId: string) => Promise<SiteRecord | null>
  siteByKey: (key: string) => Promise<SiteRecord | null>
  addSite: (site: NewSite) => Promise<SiteRecord>
  setSiteStatus: (siteId: string, status: SiteStatus) => Promise<void>
  setSiteKey: (siteId: string, key: string) => Promise<void>
  /** The site and all of its events. */
  deleteSite: (siteId: string) => Promise<void>

  // events
  insertEvent: (e: StoredEvent) => Promise<void>
  /** Events with fromMs <= ts < toMs, oldest first. */
  eventsInRange: (
    siteId: string,
    fromMs: number,
    toMs: number,
  ) => Promise<StoredEvent[]>
  /** Returns how many rows were removed. */
  deleteEventsInRange: (
    siteId: string,
    fromMs: number,
    toMs: number,
  ) => Promise<number>
  deleteEventsByPathPrefix: (siteId: string, prefix: string) => Promise<number>

  // audit
  addAudit: (e: AuditEntry) => Promise<void>

  // daily salts
  /** The salt for a UTC day (YYYY-MM-DD), created on first use. */
  getOrCreateSalt: (day: string, make: () => string) => Promise<string>
  /** Delete every salt of an earlier day. */
  pruneSalts: (today: string) => Promise<void>

  close: () => void
}
