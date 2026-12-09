import { serve } from '@hono/node-server'
import { Resolver } from 'node:dns/promises'
import { mkdirSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createApp } from './app.ts'
import { demoPageEnabled } from './demo-config.ts'
import { loadSecretKey } from './dev-secret.ts'
import { scryptHasher } from './scrypt-hasher.ts'
import { DEFAULT_RATE_LIMIT, RateLimiter } from './rate-limit.ts'
import { SaltService } from './salts.ts'
import { SqliteStorage } from './sqlite-storage.ts'
import { fileTrackerAssets } from './tracker-assets.ts'
import { allowLocalhost, dnsVerifier } from './dns-verifier.ts'
import { devVerifier } from './verifier.ts'

/** Local Node entry point. The app itself (app.ts) has no Node imports. */

const here = dirname(fileURLToPath(import.meta.url))
const env = process.env
const production = env.NODE_ENV === 'production'

const port = Number(env.PORT ?? 8787)
const host = env.HOST ?? '127.0.0.1'
const dbFile = resolve(env.DATABASE_FILE ?? `${here}/../data/analytics.sqlite`)
const trackerDist = resolve(
  env.TRACKER_DIST ?? `${here}/../../../packages/tracker/dist`,
)
const trackerPkg = JSON.parse(
  readFileSync(`${here}/../../../packages/tracker/package.json`, 'utf8'),
) as { version: string }

mkdirSync(dirname(dbFile), { recursive: true })
const storage = new SqliteStorage(dbFile)

// Real DNS TXT check by default. `*.localhost` is accepted outside production so
// the local demo page works; VERIFY_MODE=dev accepts everything (laptop only).
const verifyMode = env.VERIFY_MODE ?? 'dns'
if (verifyMode !== 'dns' && verifyMode !== 'dev')
  throw new Error('VERIFY_MODE must be "dns" or "dev".')
if (verifyMode === 'dev' && production)
  throw new Error('VERIFY_MODE=dev is not allowed in production.')
const resolver = new Resolver({ timeout: 4000, tries: 2 })
const realDns = () => dnsVerifier((name) => resolver.resolveTxt(name))
const verifier =
  verifyMode === 'dev'
    ? devVerifier
    : production || env.VERIFY_ALLOW_LOCALHOST === 'false'
      ? realDns()
      : allowLocalhost(realDns())

const portalOrigins = (env.PORTAL_ORIGINS ?? 'http://localhost:3000')
  .split(',')
  .map((s) => s.trim())

const app = createApp({
  storage,
  salts: new SaltService(storage),
  rateLimiter: new RateLimiter(DEFAULT_RATE_LIMIT),
  // Fifteen minutes, ten attempts per email or address.
  authLimiter: new RateLimiter({
    windowMs: 15 * 60_000,
    suspectAfter: 10,
    rejectAfter: 10,
  }),
  hasher: scryptHasher(),
  secretKey: loadSecretKey({
    fromEnv: env.AUTH_SECRET_KEY,
    production,
    devFile: `${dirname(dbFile)}/dev-secret.key`,
  }),
  portalUrl: env.PORTAL_URL ?? portalOrigins[0] ?? 'http://localhost:3000',
  // A Secure cookie is never sent over plain http, so only local development turns it off.
  cookieSecure: production || env.COOKIE_SECURE === 'true',
  tracker: fileTrackerAssets(trackerDist, trackerPkg.version),
  verifier,
  clock: () => Date.now(),
  portalOrigins,
  trustProxy: env.TRUST_PROXY === 'true',
  enableDemo: demoPageEnabled(env, production),
  demoEmail:
    env.DEMO_LOGIN === 'true' ? (env.DEMO_EMAIL ?? 'demo@example.org') : null,
})

serve({ fetch: app.fetch, port, hostname: host }, (info) => {
  console.log(`Ingest listening on http://${host}:${info.port}`)
  console.log(`  database   ${dbFile}`)
  console.log(`  tracker    v${trackerPkg.version} from ${trackerDist}`)
  console.log(`  verifier   ${verifier.mode}`)
  if (production && demoPageEnabled(env, production))
    console.log(
      '  demo page ON in production (ENABLE_DEMO=true): /demo is public',
    )
  if (env.DEMO_LOGIN === 'true')
    console.log(
      `  demo login ON: anyone can sign in read-only as ${env.DEMO_EMAIL ?? 'demo@example.org'}`,
    )
})
