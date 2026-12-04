/**
 * Path normalization. Runs on every URL before anything is stored, so wallet
 * addresses, emails and IDs never reach the database.
 *
 * Rules are fixed and tenants cannot change them. Order (see docs/DECISIONS.md
 * D-006): strip query and fragment, then per path segment:
 *
 *   1. Stellar strkeys: S... -> {redacted}, G... -> {account},
 *      C... -> {contract}, M... (69 chars) -> {muxed}
 *   2. email-like               -> {email}
 *   3. UUID                     -> {uuid}
 *   4. hex of 32+ chars         -> {hash}
 *   5. pure integer             -> {id}
 *   6. over 40 chars or looks like a token -> {token}
 *   7. query/fragment dropped, except utm_source, utm_medium, utm_campaign
 *      (returned separately in `utm`, never inside `path`).
 *
 * Strkeys are matched by pattern only (no checksum): anything shaped like a
 * key is redacted, which errs on the side of privacy. Secret keys must never
 * be logged, so nothing in this module logs.
 */

export const PLACEHOLDERS = {
  redacted: '{redacted}',
  account: '{account}',
  contract: '{contract}',
  muxed: '{muxed}',
  email: '{email}',
  uuid: '{uuid}',
  hash: '{hash}',
  id: '{id}',
  token: '{token}',
} as const

export interface Utm {
  source?: string
  medium?: string
  campaign?: string
}

export interface NormalizedUrl {
  /** Normalized path, always starts with "/". No query, no fragment. */
  path: string
  /** Allowed campaign parameters, each passed through the same segment rules. */
  utm: Utm
}

const B32 = '[A-Z2-7]'
// Boundaries stop us matching inside a longer base32-looking run.
const strkey = (lead: string, rest: number) =>
  new RegExp(`(?<!${B32})${lead}${B32}{${rest}}(?!${B32})`, 'g')

const RE_SECRET = strkey('S', 55)
const RE_ACCOUNT = strkey('G', 55)
const RE_CONTRACT = strkey('C', 55)
const RE_MUXED = strkey('M', 68)

const EMAIL_PART = '[^\\s@/:;,]+'
const RE_EMAIL = new RegExp(`${EMAIL_PART}@${EMAIL_PART}\\.${EMAIL_PART}`, 'g')
const RE_UUID =
  /(?<![0-9a-f])[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?![0-9a-f])/gi
const RE_HASH = /(?<![0-9a-f])[0-9a-f]{32,}(?![0-9a-f])/gi
const RE_INTEGER = /^\d+$/
const RE_JWT = /^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*$/

const MAX_SEGMENT = 40
const TOKEN_MIN = 24
const UTM_MAX = 100

/** True for opaque, key-like strings (API keys, session ids, JWTs). */
export function looksLikeToken(s: string): boolean {
  if (RE_JWT.test(s)) return true
  const hasDigit = /\d/.test(s)
  const hasLower = /[a-z]/.test(s)
  const hasUpper = /[A-Z]/.test(s)
  // Long run of alphanumerics mixing letters and digits.
  if (/^[A-Za-z0-9]+$/.test(s) && s.length >= TOKEN_MIN) {
    return hasDigit && (hasLower || hasUpper)
  }
  // base64url style: needs all three classes, so readable slugs
  // ("2026-12-04-product-update") are left alone.
  if (/^[A-Za-z0-9_-]+$/.test(s) && s.length >= TOKEN_MIN) {
    return hasDigit && hasLower && hasUpper
  }
  return false
}

function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s)
  } catch {
    return s
  }
}

const isPlaceholderOnly = (s: string) => /^\{[a-z_]+\}$/.test(s)

/** Normalize one path segment (or one utm value). */
export function normalizeSegment(raw: string): string {
  const decoded = safeDecode(raw)
  let s = decoded
  // 1. strkeys (secret first so it can never be mistaken for anything else)
  s = s.replace(RE_SECRET, PLACEHOLDERS.redacted)
  s = s.replace(RE_MUXED, PLACEHOLDERS.muxed)
  s = s.replace(RE_ACCOUNT, PLACEHOLDERS.account)
  s = s.replace(RE_CONTRACT, PLACEHOLDERS.contract)
  // 2. email
  s = s.replace(RE_EMAIL, PLACEHOLDERS.email)
  // 3. uuid, 4. long hex (embedded matches too, e.g. "receipt_<hash>.json")
  s = s.replace(RE_UUID, PLACEHOLDERS.uuid)
  s = s.replace(RE_HASH, PLACEHOLDERS.hash)

  if (isPlaceholderOnly(s)) return s
  // 5. integer
  if (RE_INTEGER.test(s)) return PLACEHOLDERS.id
  // 6. token or over-long
  if (s.length > MAX_SEGMENT || looksLikeToken(s)) return PLACEHOLDERS.token

  // Nothing matched: keep the original text (still percent-encoded as sent).
  return s === decoded ? raw : s
}

function splitUrl(input: string): { pathname: string; search: string } {
  const trimmed = input.trim()
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed)) {
    try {
      const u = new URL(trimmed)
      return { pathname: u.pathname, search: u.search }
    } catch {
      // fall through to plain splitting
    }
  }
  const noHash = trimmed.split('#', 1)[0] ?? ''
  const q = noHash.indexOf('?')
  return q === -1
    ? { pathname: noHash, search: '' }
    : { pathname: noHash.slice(0, q), search: noHash.slice(q) }
}

function normalizeUtmValue(raw: string): string | undefined {
  const v = normalizeSegment(raw.replace(/\+/g, ' ').trim())
  if (v === '') return undefined
  return v.length > UTM_MAX ? v.slice(0, UTM_MAX) : v
}

/** Normalize a path or full URL. Returns the stored path plus allowed utm values. */
export function normalizeUrl(input: string): NormalizedUrl {
  const { pathname, search } = splitUrl(input)
  const segments = pathname
    .split('/')
    .filter((seg) => seg !== '')
    .map(normalizeSegment)
  const path = `/${segments.join('/')}`

  const utm: Utm = {}
  if (search) {
    const params = new URLSearchParams(search)
    const source = params.get('utm_source')
    const medium = params.get('utm_medium')
    const campaign = params.get('utm_campaign')
    const s = source === null ? undefined : normalizeUtmValue(source)
    const m = medium === null ? undefined : normalizeUtmValue(medium)
    const c = campaign === null ? undefined : normalizeUtmValue(campaign)
    if (s !== undefined) utm.source = s
    if (m !== undefined) utm.medium = m
    if (c !== undefined) utm.campaign = c
  }
  return { path, utm }
}

/** Convenience: just the normalized path. */
export function normalizePath(input: string): string {
  return normalizeUrl(input).path
}

/** Does a string contain anything shaped like a Stellar secret key? */
export function containsSecretKey(s: string): boolean {
  return new RegExp(RE_SECRET.source).test(s)
}

/** Does a string contain anything shaped like a Stellar address or key? */
export function containsStrkey(s: string): boolean {
  return [RE_SECRET, RE_MUXED, RE_ACCOUNT, RE_CONTRACT].some((re) =>
    new RegExp(re.source).test(s),
  )
}
