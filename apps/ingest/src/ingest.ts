import { containsStrkey, normalizeUrl } from '@n101/path-rules'
import { CountryCode, IngestEvent } from '@n101/schemas'
import type { TrustClass } from '@n101/schemas'
import type { RateLimiter } from './rate-limit.ts'
import type { SaltService } from './salts.ts'
import type { Storage, StoredEvent } from './storage.ts'
import { looksAutomated, parseUserAgent } from './ua.ts'
import { visitorKey } from './visitor-key.ts'

/**
 * The collect pipeline. One request in, at most one stored row out:
 *
 *   validate -> find site -> check Origin -> label (bot, rate) -> normalize
 *   -> derive visitor key, country, browser/OS/device -> store -> forget.
 *
 * The IP address and the raw user agent exist only as function arguments here.
 * They are never written anywhere, never logged, and never part of the result.
 */

export interface CollectInput {
  /** Raw request body text. */
  body: string
  /** Value of the Origin header, if any. */
  origin: string | null
  /** In memory only. */
  ip: string
  /** In memory only. */
  userAgent: string
  /** Country the edge reported (CF-IPCountry), if any. */
  country: string | null
  nowMs: number
}

export type CollectResult =
  | { ok: true }
  | { ok: false; status: 400 | 403 | 404 | 413 | 429; error: string }

export interface IngestDeps {
  storage: Storage
  salts: SaltService
  rateLimiter: RateLimiter
  /** Count of refused requests (origin mismatch, hard rate limit). Counters only. */
  onRejected?: (reason: 'origin' | 'rate') => void
}

export const MAX_BODY_CHARS = 4096

const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10)

/** Hostname of an Origin header value, lowercase, or null if unusable. */
export function originHost(origin: string | null): string | null {
  if (!origin || origin === 'null') return null
  try {
    return new URL(origin).hostname.toLowerCase()
  } catch {
    return null
  }
}

/** Referrers are stored as a bare domain: no path, no query, no "www.". */
export function referrerDomain(
  referrer: string | undefined,
  ownDomain: string,
): string | null {
  if (!referrer) return null
  let host: string
  try {
    const u = new URL(referrer)
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null
    host = u.hostname.toLowerCase()
  } catch {
    return null
  }
  host = host.replace(/^www\./, '')
  if (host === '' || host.length > 253) return null
  // Internal navigation is not a referrer.
  if (host === ownDomain.replace(/^www\./, '')) return null
  // A wallet address must never end up in a domain column either.
  if (containsStrkey(host.toUpperCase())) return null
  return host
}

/** CF-IPCountry style values only: two letters, and not the "unknown" markers. */
export function cleanCountry(raw: string | null): string | null {
  if (!raw) return null
  const code = raw.trim().toUpperCase()
  if (code === 'XX' || code === 'T1') return null
  return CountryCode.safeParse(code).success ? code : null
}

export async function collect(
  input: CollectInput,
  deps: IngestDeps,
): Promise<CollectResult> {
  if (input.body.length > MAX_BODY_CHARS)
    return { ok: false, status: 413, error: 'Payload too large.' }

  let json: unknown
  try {
    json = JSON.parse(input.body)
  } catch {
    return { ok: false, status: 400, error: 'Body must be JSON.' }
  }
  const parsed = IngestEvent.safeParse(json)
  if (!parsed.success)
    return { ok: false, status: 400, error: 'Invalid event.' }
  const event = parsed.data
  if (event.type === 'event' && !event.name)
    return { ok: false, status: 400, error: 'Custom events need a name.' }

  const site = await deps.storage.siteByKey(event.site)
  if (!site) return { ok: false, status: 404, error: 'Unknown site.' }

  // A page on another domain is using this site's key. Refused, not stored.
  const host = originHost(input.origin)
  if (input.origin !== null && host !== site.domain) {
    deps.onRejected?.('origin')
    return { ok: false, status: 403, error: 'Origin does not match the site.' }
  }

  const day = isoDay(input.nowMs)
  const key = await visitorKey(
    await deps.salts.saltFor(day),
    input.ip,
    input.userAgent,
    site.id,
  )

  const rate = deps.rateLimiter.hit(key, input.nowMs)
  if (rate === 'reject') {
    deps.onRejected?.('rate')
    return { ok: false, status: 429, error: 'Too many events.' }
  }

  // Suspect traffic is kept and labelled, never dropped (docs/PRIVACY.md rule 6).
  const suspect =
    rate === 'suspect' ||
    event.automated === true ||
    input.origin === null || // not a browser request
    looksAutomated(input.userAgent)
  const trust: TrustClass = suspect ? 'suspect' : 'verified'

  const { path, utm } = normalizeUrl(event.url)
  const ua = parseUserAgent(input.userAgent)

  const row: StoredEvent = {
    siteId: site.id,
    ts: input.nowMs,
    type: event.type,
    path,
    referrerDomain: referrerDomain(event.referrer, site.domain),
    country: cleanCountry(input.country),
    browser: ua.browser,
    os: ua.os,
    device: ua.device,
    utmSource: utm.source ?? null,
    utmMedium: utm.medium ?? null,
    utmCampaign: utm.campaign ?? null,
    visitorKey: key,
    trust,
    // `event.data` is reserved and dropped here (Q2 default: names only).
    eventName: event.type === 'event' ? (event.name ?? null) : null,
  }
  await deps.storage.insertEvent(row)
  return { ok: true }
}
