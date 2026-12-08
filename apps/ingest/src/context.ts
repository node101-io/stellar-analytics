import type { RateLimiter } from './rate-limit.ts'
import type { PasswordHasher } from './password.ts'
import type { SaltService } from './salts.ts'
import type { Storage, TenantRecord, UserRecord } from './storage.ts'
import type { TrackerAssets } from './tracker-assets.ts'
import type { DomainVerifier } from './verifier.ts'

export interface AppDeps {
  storage: Storage
  salts: SaltService
  /** Collect endpoint: per visitor key. */
  rateLimiter: RateLimiter
  /** Sign-in and sign-up attempts, keyed by a hash of the email or address. */
  authLimiter: RateLimiter
  hasher: PasswordHasher
  /** 32 bytes as hex. Encrypts TOTP secrets at rest. */
  secretKey: string
  tracker: TrackerAssets
  verifier: DomainVerifier
  /** Milliseconds since epoch. Injected so tests control the day. */
  clock: () => number
  /** Origins allowed to call /api from a browser (the portal). */
  portalOrigins: string[]
  /** Base URL of the portal, used to build invite links. */
  portalUrl: string
  /** Set the cookie's Secure flag (always on outside local development). */
  cookieSecure: boolean
  /** Trust CF-Connecting-IP / X-Forwarded-For. Only behind a proxy you control. */
  trustProxy: boolean
  enableDemo: boolean
  /**
   * Email of the account the "Try the demo" button signs in as, or null when
   * the button is off (the default). That account must be a read-only member.
   */
  demoEmail: string | null
}

/** What the Node adapter puts on `c.env`. Declared structurally: no Node import here. */
export interface NodeBindings {
  incoming?: { socket?: { remoteAddress?: string } }
}

export type Env = {
  Bindings: NodeBindings
  Variables: { user: UserRecord; tenant: TenantRecord }
}

export const DAY_MS = 86_400_000
export const SESSION_TTL_MS = 14 * DAY_MS
export const INVITE_TTL_MS = 7 * DAY_MS
/** A demo session is short: it needs no password, so it should not linger. */
export const DEMO_SESSION_TTL_MS = 12 * 60 * 60_000
export const LOGIN_CHALLENGE_TTL_MS = 10 * 60_000
export const SETUP_CHALLENGE_TTL_MS = 30 * 60_000
export const UNFINISHED_ACCOUNT_TTL_MS = 60 * 60_000
export const MAX_CODE_ATTEMPTS = 5
export const PRODUCT_ISSUER = '101 Analytics'
