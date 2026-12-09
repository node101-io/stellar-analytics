import trackerPkg from '../../../packages/tracker/package.json' with { type: 'json' }
import { createApp } from './app.ts'
import { bindingTrackerAssets } from './asset-tracker-assets.ts'
import type { D1Database, Fetcher, RateLimit } from './cf-types.ts'
import { D1Storage } from './d1-storage.ts'
import { demoPageEnabled } from './demo-config.ts'
import { dnsVerifier } from './dns-verifier.ts'
import { dohResolveTxt } from './doh-resolver.ts'
import { pbkdf2Hasher } from './pbkdf2-hasher.ts'
import { DEFAULT_RATE_LIMIT, RateLimiter } from './rate-limit.ts'
import type { Limiter, RateLimitOptions } from './rate-limit.ts'
import { SaltService } from './salts.ts'

/**
 * Cloudflare Workers entry point (wrangler.jsonc). The Node entry is server.ts;
 * both build the same app from app.ts, only the edges differ:
 *
 *   storage    D1 (d1-storage.ts)          instead of better-sqlite3
 *   passwords  PBKDF2 (pbkdf2-hasher.ts)   instead of node:crypto scrypt
 *   DNS        DNS-over-HTTPS              instead of node:dns
 *   tracker    ASSETS binding              instead of node:fs
 *   limits     in-memory per isolate, plus the edge rate limiting binding
 */

export interface WorkerEnv {
  DB: D1Database
  ASSETS: Fetcher
  /** Worker secret, 64 hex characters. Encrypts the two-factor secrets. */
  AUTH_SECRET_KEY?: string
  PORTAL_ORIGINS?: string
  PORTAL_URL?: string
  TRUST_PROXY?: string
  ENABLE_DEMO?: string
  DEMO_LOGIN?: string
  DEMO_EMAIL?: string
  /** `development` only for `wrangler dev` on http://localhost (no Secure cookie). */
  ENVIRONMENT?: string
  /** Hard limit on events per visitor key, shared across isolates of a location. */
  COLLECT_LIMIT?: RateLimit
  /** Hard limit on sign-in and sign-up attempts per hashed email or address. */
  AUTH_LIMIT?: RateLimit
}

/**
 * The in-memory limiter labels suspect traffic (per isolate). The binding, when
 * present, adds a limit that holds across isolates: over it means 'reject'.
 */
function edgeLimited(
  opts: RateLimitOptions,
  binding: RateLimit | undefined,
): Limiter {
  const local = new RateLimiter(opts)
  return {
    async hit(key, nowMs) {
      const verdict = local.hit(key, nowMs)
      if (verdict === 'reject' || !binding) return verdict
      const { success } = await binding.limit({ key })
      return success ? verdict : 'reject'
    },
  }
}

/** Every response says "do not index": the service is not meant to be found by search engines. */
const NO_INDEX = 'noindex, nofollow, noarchive'

const ROBOTS_TXT = 'User-agent: *\nAllow: /\n'

function build(env: WorkerEnv) {
  const production = env.ENVIRONMENT !== 'development'
  if (production && !env.AUTH_SECRET_KEY)
    throw new Error('Set the AUTH_SECRET_KEY secret (64 hex characters).')
  const storage = new D1Storage(env.DB)
  const portalOrigins = (env.PORTAL_ORIGINS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  return createApp({
    storage,
    salts: new SaltService(storage),
    rateLimiter: edgeLimited(DEFAULT_RATE_LIMIT, env.COLLECT_LIMIT),
    authLimiter: edgeLimited(
      { windowMs: 15 * 60_000, suspectAfter: 10, rejectAfter: 10 },
      env.AUTH_LIMIT,
    ),
    hasher: pbkdf2Hasher(),
    secretKey: env.AUTH_SECRET_KEY ?? '0'.repeat(64),
    portalUrl: env.PORTAL_URL ?? portalOrigins[0] ?? '',
    cookieSecure: production,
    tracker: bindingTrackerAssets(env.ASSETS, trackerPkg.version),
    verifier: dnsVerifier(dohResolveTxt()),
    clock: () => Date.now(),
    portalOrigins,
    trustProxy: env.TRUST_PROXY === 'true',
    enableDemo: demoPageEnabled(env, production),
    demoEmail:
      env.DEMO_LOGIN === 'true' ? (env.DEMO_EMAIL ?? 'demo@example.org') : null,
  })
}

// One app per isolate, so the salt cache and the in-memory limiters live
// across requests. The env object is the same for the isolate's lifetime.
let cached: { env: WorkerEnv; app: ReturnType<typeof createApp> } | null = null

export default {
  async fetch(
    request: Request,
    env: WorkerEnv,
    ctx: unknown,
  ): Promise<Response> {
    if (new URL(request.url).pathname === '/robots.txt')
      return new Response(ROBOTS_TXT, {
        headers: { 'content-type': 'text/plain', 'x-robots-tag': NO_INDEX },
      })
    if (cached?.env !== env) cached = { env, app: build(env) }
    const res = await cached.app.fetch(request, env, ctx as never)
    const out = new Response(res.body, res)
    out.headers.set('x-robots-tag', NO_INDEX)
    return out
  },
}
