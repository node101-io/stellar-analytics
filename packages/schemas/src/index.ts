import { containsStrkey } from '@n101/path-rules'
import { z } from 'zod'

/**
 * Shared contracts. Zod at every boundary: repository outputs in the portal,
 * ingest input and query responses in phase 2. Types are inferred from here.
 */

// ---------- primitives ----------

/** YYYY-MM-DD, UTC. */
export const IsoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD')
export const IsoDateTime = z.string().datetime()

/** Verified traffic is counted by default; suspect is kept and labelled. */
export const TrustClass = z.enum(['verified', 'suspect'])
export type TrustClass = z.infer<typeof TrustClass>

/** What the dashboard toggle asks for: verified only, or everything. */
export const TrustFilter = z.enum(['verified', 'all'])
export type TrustFilter = z.infer<typeof TrustFilter>

/** Two-letter country code only. No region, no city (docs/PRIVACY.md). */
export const CountryCode = z.string().regex(/^[A-Z]{2}$/)

// ---------- tenants, users, sites ----------

export const SiteStatus = z.enum(['verified', 'pending'])
export type SiteStatus = z.infer<typeof SiteStatus>

const HOSTNAME_RE = /^(?=.{1,253}$)(?!-)([a-z0-9-]{1,63}(?<!-)\.)+[a-z]{2,63}$/

/** A bare hostname as visitors see it: no scheme, no path, lowercase. */
export const Hostname = z
  .string()
  .trim()
  .toLowerCase()
  .regex(HOSTNAME_RE, 'Enter a hostname such as example.org')

export const Site = z.object({
  id: z.string(),
  /** Public site key, goes in the script tag as data-site. */
  key: z.string().regex(/^st_[A-Za-z0-9]{6,}$/),
  domain: Hostname,
  name: z.string().nullable(),
  status: SiteStatus,
  createdAt: IsoDate,
  /** Value of the DNS TXT record the tenant must publish. */
  verificationToken: z.string(),
  firstEventAt: IsoDateTime.nullable(),
  /** Events currently stored for this site (shown where erasure scope is chosen). */
  storedEvents: z.number().int().nonnegative(),
})
export type Site = z.infer<typeof Site>

export const AddSiteInput = z.object({
  domain: Hostname,
  name: z.string().trim().max(80).optional(),
})
export type AddSiteInput = z.infer<typeof AddSiteInput>

export const Tenant = z.object({ id: z.string(), name: z.string() })
export type Tenant = z.infer<typeof Tenant>

export const Role = z.enum(['owner', 'member'])
export type Role = z.infer<typeof Role>

export const User = z.object({
  id: z.string(),
  name: z.string(),
  email: z.email(),
})
export type User = z.infer<typeof User>

export const Member = User.extend({
  role: Role,
  status: z.enum(['active', 'invited']),
})
export type Member = z.infer<typeof Member>

export const Session = z.object({ user: User, tenant: Tenant, role: Role })
export type Session = z.infer<typeof Session>

export const VerifyResult = z.object({
  status: SiteStatus,
  checkedAt: IsoDateTime,
  record: z.object({
    type: z.literal('TXT'),
    name: z.string(),
    value: z.string(),
  }),
})
export type VerifyResult = z.infer<typeof VerifyResult>

// ---------- stats ----------

export const StatsQuery = z
  .object({
    siteId: z.string(),
    from: IsoDate,
    to: IsoDate,
    trust: TrustFilter,
  })
  .refine((q) => q.from <= q.to, 'from must not be after to')
export type StatsQuery = z.infer<typeof StatsQuery>

export const MetricValues = z.object({
  pageViews: z.number().nonnegative(),
  /** Exact for one day. For longer ranges: average of daily exact counts. */
  uniqueVisitors: z.number().nonnegative(),
  visits: z.number().nonnegative(),
  /** 0 to 100. */
  bounceRate: z.number().min(0).max(100),
  avgSessionSeconds: z.number().nonnegative(),
})
export type MetricValues = z.infer<typeof MetricValues>

export const StatsSummary = z.object({
  current: MetricValues,
  /** Equal-length range before `from`. Null when there is nothing to compare. */
  previous: MetricValues.nullable(),
  /** 'daily' for a single day, 'avg-daily' for longer ranges (D-013). */
  uniqueVisitorsMode: z.enum(['daily', 'avg-daily']),
  /** Always computed over all traffic, whatever the trust filter says. */
  suspect: z.object({
    pageViews: z.number().nonnegative(),
    verifiedPageViews: z.number().nonnegative(),
    /** 0 to 100. */
    sharePct: z.number().min(0).max(100),
  }),
})
export type StatsSummary = z.infer<typeof StatsSummary>

export const TimeseriesPoint = z.object({
  date: IsoDate,
  /** Verified page views (always present). */
  pageViews: z.number().nonnegative(),
  /** Suspect page views, shown as the blue line when trust is 'all'. */
  suspectPageViews: z.number().nonnegative(),
  uniqueVisitors: z.number().nonnegative(),
  visits: z.number().nonnegative(),
  /** Daily values (verified traffic), used for the metric sparklines. */
  bounceRate: z.number().min(0).max(100),
  avgSessionSeconds: z.number().nonnegative(),
})
export type TimeseriesPoint = z.infer<typeof TimeseriesPoint>

export const BreakdownDimension = z.enum([
  'page',
  'referrer',
  'country',
  'browser',
  'os',
  'device',
])
export type BreakdownDimension = z.infer<typeof BreakdownDimension>

export const BreakdownQuery = StatsQuery.and(
  z.object({ dimension: BreakdownDimension }),
)
export type BreakdownQuery = z.infer<typeof BreakdownQuery>

export const BreakdownRow = z.object({
  /** Normalized path, referrer domain, country code, browser name ... */
  key: z.string(),
  /** Visitors counted per day and summed over the range. */
  visitors: z.number().nonnegative(),
  pageViews: z.number().nonnegative(),
  /** True for paths that had sensitive segments replaced. */
  normalized: z.boolean().optional(),
})
export type BreakdownRow = z.infer<typeof BreakdownRow>

/**
 * Custom event names: short, no spaces. Names shaped like Stellar addresses
 * are rejected so a wallet can never end up in the data.
 */
export const CustomEventName = z
  .string()
  .regex(
    /^[A-Za-z][A-Za-z0-9_.:-]{0,63}$/,
    'Use letters, digits and _ . : - (max 64)',
  )
  .refine(
    (n) => !containsStrkey(n),
    'Event names must not look like Stellar addresses',
  )
export type CustomEventName = z.infer<typeof CustomEventName>

export const CustomEventRow = z.object({
  name: CustomEventName,
  count: z.number().nonnegative(),
  uniqueVisitors: z.number().nonnegative(),
  /** Share of all custom events in the range, 0 to 100. */
  sharePct: z.number().min(0).max(100),
  /** Daily counts across the range, oldest first. */
  trend: z.array(z.number().nonnegative()),
  lastSeen: IsoDateTime,
})
export type CustomEventRow = z.infer<typeof CustomEventRow>

// ---------- phase 2: ingest contract ----------

export const IngestEvent = z.object({
  /** Site key from the script tag (data-site). */
  site: z.string().regex(/^st_[A-Za-z0-9]{6,}$/),
  type: z.enum(['pageview', 'event']),
  /** Page URL as the browser sees it. Normalized server-side before storage. */
  url: z.string().max(2048),
  referrer: z.string().max(2048).optional(),
  /** Required when type is 'event'. */
  name: CustomEventName.optional(),
  /** Reserved. Dropped by the ingest in the MVP (docs/DECISIONS.md Q2). */
  data: z.record(z.string(), z.unknown()).optional(),
  /** Tracker reports whether the browser says it is automated. One bit. */
  automated: z.boolean().optional(),
})
export type IngestEvent = z.infer<typeof IngestEvent>

// ---------- accounts, sessions, team ----------

const Email = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email('Enter a valid email address.'))
  .pipe(z.string().max(254))

export const Password = z
  .string()
  .min(12, 'Use at least 12 characters.')
  .max(256, 'Use at most 256 characters.')

export const SignUpInput = z.object({
  org: z.string().trim().min(1, 'Enter a name.').max(80),
  email: Email,
  password: Password,
  /** Defaults to the part of the email before the @. */
  name: z.string().trim().min(1).max(80).optional(),
})
export type SignUpInput = z.infer<typeof SignUpInput>

export const LoginInput = z.object({
  email: Email,
  password: z.string().min(1).max(256),
})
export type LoginInput = z.infer<typeof LoginInput>

/** Six digits from an authenticator app. */
export const TotpCode = z.string().regex(/^\d{6}$/, 'Enter the 6-digit code.')
/** `xxxxx-xxxxx`, base32 letters and digits. Case does not matter. */
export const RecoveryCode = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z2-7]{5}-[a-z2-7]{5}$/, 'Enter a recovery code like abcde-fghij.')

export const TotpRequired = z.object({
  step: z.literal('totp'),
  /** Short-lived, single purpose token for the second step. */
  challenge: z.string(),
})
/** First-time setup: the secret to add to an authenticator app. */
export const TotpSetup = z.object({
  step: z.literal('totp-setup'),
  challenge: z.string(),
  /** Base32, shown once for manual entry. */
  secret: z.string(),
  otpauthUri: z.string(),
})
export const AuthStepResponse = z.discriminatedUnion('step', [
  TotpRequired,
  TotpSetup,
])
export type AuthStepResponse = z.infer<typeof AuthStepResponse>

export const TotpLoginInput = z
  .object({
    challenge: z.string().min(1),
    code: TotpCode.optional(),
    recoveryCode: RecoveryCode.optional(),
  })
  .refine(
    (v) => (v.code === undefined) !== (v.recoveryCode === undefined),
    'Send either a code or a recovery code.',
  )
export type TotpLoginInput = z.infer<typeof TotpLoginInput>

export const EnrollInput = z.object({
  challenge: z.string().min(1),
  code: TotpCode,
})
export type EnrollInput = z.infer<typeof EnrollInput>

export const EnrollResult = z.object({
  session: Session,
  /** Eight one-time codes, shown once. Only their hashes are stored. */
  recoveryCodes: z.array(z.string()),
})
export type EnrollResult = z.infer<typeof EnrollResult>

export const InviteInput = z.object({ email: Email, role: Role })
export type InviteInput = z.infer<typeof InviteInput>

/** `link` is the one-time join URL the owner sends to the invited person. */
export const InviteResult = z.object({ member: Member, link: z.string() })
export type InviteResult = z.infer<typeof InviteResult>

export const InvitePreview = z.object({
  email: z.string(),
  org: z.string(),
  role: Role,
})
export type InvitePreview = z.infer<typeof InvitePreview>

export const AcceptInviteInput = z.object({
  token: z.string().min(1),
  name: z.string().trim().min(1, 'Enter your name.').max(80),
  password: Password,
})
export type AcceptInviteInput = z.infer<typeof AcceptInviteInput>

export const ChangeRoleInput = z.object({ role: Role })

/** Destructive calls repeat the thing's name, as the confirm dialogs ask. */
export const DeleteConfirm = z.object({ confirm: z.string().min(1) })

export const EraseInput = z.discriminatedUnion('scope', [
  z.object({
    scope: z.literal('range'),
    confirm: z.string().min(1),
    from: IsoDate,
    to: IsoDate,
  }),
  z.object({
    scope: z.literal('path'),
    confirm: z.string().min(1),
    /** Matched against normalized paths, e.g. `/account/`. */
    prefix: z.string().min(1).max(200).startsWith('/'),
  }),
])
export type EraseInput = z.infer<typeof EraseInput>

export const EraseResult = z.object({ deleted: z.number().int().nonnegative() })
export type EraseResult = z.infer<typeof EraseResult>

// ---------- domain verification ----------

/** DNS TXT record host the tenant publishes: _node101-verify.<domain>. */
export const VERIFY_RECORD_LABEL = '_node101-verify'
export const VERIFY_VALUE_PREFIX = 'node101-verify='

export function verifyRecord(domain: string, token: string) {
  return {
    type: 'TXT' as const,
    name: `${VERIFY_RECORD_LABEL}.${domain}`,
    value: `${VERIFY_VALUE_PREFIX}${token}`,
  }
}
