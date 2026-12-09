import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadSecretKey } from './dev-secret.ts'
import { collect } from './ingest.ts'
import { randomAlnum } from './ids.ts'
import { RateLimiter } from './rate-limit.ts'
import { pbkdf2Hasher } from './pbkdf2-hasher.ts'
import { scryptHasher } from './scrypt-hasher.ts'
import { encryptSecret } from './secrets.ts'
import { newTotpSecret, otpauthUri } from './totp.ts'
import { SaltService } from './salts.ts'
import { SqliteStorage } from './sqlite-storage.ts'

/**
 * Demo data: ~30 days of traffic for the site DEMO_DOMAIN (default "demo.localhost"), fed
 * through the same collect() pipeline as real events (so paths are normalized,
 * visitor keys are salted HMACs, and no IP or user agent is stored).
 *
 *   pnpm --filter @n101/ingest seed          add the site and data
 *   pnpm --filter @n101/ingest seed --force  add more data to a site that has some
 */

const here = dirname(fileURLToPath(import.meta.url))
const dbFile = resolve(
  process.env.DATABASE_FILE ?? `${here}/../data/analytics.sqlite`,
)
// The demo site's domain. A hosted demo sets DEMO_DOMAIN to the host that serves /demo
// (for example the ingest's own hostname), because events are accepted only when the
// page's hostname equals the site's domain.
const DOMAIN = process.env.DEMO_DOMAIN ?? 'demo.localhost'
const DAYS = 30
const DAY_MS = 86_400_000

// Small deterministic PRNG so two seeds look alike.
function mulberry32(seed: number) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const rand = mulberry32(101)
const pick = <T>(items: readonly T[]): T =>
  items[Math.floor(rand() * items.length)] as T
const weighted = <T>(items: readonly (readonly [T, number])[]): T => {
  const total = items.reduce((n, [, w]) => n + w, 0)
  let r = rand() * total
  for (const [item, w] of items) {
    r -= w
    if (r <= 0) return item
  }
  return items[0]?.[0] as T
}

const UAS = [
  [
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
    40,
  ],
  [
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
    18,
  ],
  [
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
    14,
  ],
  [
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
    14,
  ],
  [
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
    10,
  ],
  [
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:127.0) Gecko/20100101 Firefox/127.0',
    6,
  ],
  [
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36 Edg/126.0.0.0',
    5,
  ],
  [
    'Mozilla/5.0 (iPad; CPU OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
    3,
  ],
] as const
const BOT_UAS = [
  'curl/8.7.1',
  'python-requests/2.32.3',
  'Mozilla/5.0 (Linux; x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/126.0.0.0 Safari/537.36',
  'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
] as const
const COUNTRIES = [
  ['US', 30],
  ['TR', 14],
  ['DE', 10],
  ['GB', 8],
  ['NL', 6],
  ['FR', 5],
  ['SG', 5],
  ['NG', 4],
  ['BR', 4],
  ['IN', 4],
  [null, 3],
] as const
const REFERRERS = [
  [undefined, 38],
  ['https://www.google.com/', 20],
  ['https://x.com/somepost', 14],
  ['https://stellar.org/ecosystem', 10],
  ['https://www.reddit.com/r/stellar/', 8],
  ['https://t.co/abc', 6],
  ['https://news.ycombinator.com/item?id=1', 4],
] as const
const WALLET = `G${'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567ABCDEFGHIJKLMNOPQRSTUVWXY'.slice(0, 55)}`
const PAGES = [
  ['/', 30],
  ['/pricing', 10],
  ['/docs', 12],
  ['/docs/getting-started', 9],
  ['/swap', 14],
  [`/account/${WALLET}`, 8],
  ['/tx/9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08', 5],
  ['/blog/launch', 6],
  ['/pool/123', 6],
] as const
const EVENTS = [
  ['wallet_connected', 0.3],
  ['swap_clicked', 0.22],
  ['docs_opened', 0.12],
  ['signup_started', 0.08],
] as const

const storage = new SqliteStorage(
  (mkdirSync(dirname(dbFile), { recursive: true }), dbFile),
)
if (process.env.NODE_ENV === 'production') {
  console.error('The seed script is for local development only.')
  process.exit(1)
}

// A demo account that can sign in. Its two-factor key is fixed and printed, so
// you can add it to an authenticator app once and keep using it.
// SEED_HASHER=pbkdf2 when the data goes to D1 (export-sql.ts): Workers cannot check scrypt.
const hasher =
  process.env.SEED_HASHER === 'pbkdf2' ? pbkdf2Hasher() : scryptHasher()
const DEMO_EMAIL = process.env.SEED_EMAIL ?? 'owner@example.org'
const DEMO_PASSWORD =
  process.env.SEED_PASSWORD ?? 'correct horse battery staple'
const DEMO_TOTP_SECRET = process.env.SEED_TOTP_SECRET ?? 'JBSWY3DPEHPK3PXP'
if (!(await storage.getTenant('t_local'))) {
  await storage.createTenant({
    id: 't_local',
    name: 'Local workspace',
    createdAt: new Date().toISOString().slice(0, 10),
  })
}
const secretKey = loadSecretKey({
  fromEnv: process.env.AUTH_SECRET_KEY,
  production: false,
  devFile: `${dirname(dbFile)}/dev-secret.key`,
})
if (!(await storage.userByEmail(DEMO_EMAIL))) {
  await storage.createUser({
    id: 'u_local',
    tenantId: 't_local',
    name: 'Local owner',
    email: DEMO_EMAIL,
    passwordHash: await hasher.hash(DEMO_PASSWORD),
    role: 'owner',
    totpSecretEnc: await encryptSecret(secretKey, DEMO_TOTP_SECRET),
    createdAt: Date.now(),
  })
  await storage.enableTotp('u_local', 0)
}

// The "Try the demo" button signs in as this read-only member. Nobody knows its
// password, so it can be reached only through the button (DEMO_LOGIN=true).
const READONLY_EMAIL = process.env.DEMO_EMAIL ?? 'demo@example.org'
if (!(await storage.userByEmail(READONLY_EMAIL))) {
  await storage.createUser({
    id: 'u_demo',
    tenantId: 't_local',
    name: 'Demo visitor',
    email: READONLY_EMAIL,
    passwordHash: await hasher.hash(randomAlnum(48)),
    role: 'member',
    totpSecretEnc: await encryptSecret(secretKey, newTotpSecret()),
    createdAt: Date.now(),
  })
  await storage.enableTotp('u_demo', 0)
}
console.log(`Demo account: ${DEMO_EMAIL} / ${DEMO_PASSWORD}`)
console.log(`Two-factor key (add to an authenticator app): ${DEMO_TOTP_SECRET}`)
console.log(`  ${otpauthUri('101 Analytics', DEMO_EMAIL, DEMO_TOTP_SECRET)}`)
console.log(
  `"Try the demo" signs in read-only as ${READONLY_EMAIL} (start the ingest with DEMO_LOGIN=true)`,
)
const tenant = 't_local'
let site = (await storage.listSites(tenant)).find((s) => s.domain === DOMAIN)
if (!site) {
  site = await storage.addSite({
    id: `s_${randomAlnum(8)}`,
    tenantId: tenant,
    key: `st_${randomAlnum(8)}`,
    domain: DOMAIN,
    name: 'Demo site',
    status: 'verified',
    createdAt: new Date(Date.now() - DAYS * DAY_MS).toISOString().slice(0, 10),
    verificationToken: randomAlnum(14),
  })
}
if (site.storedEvents > 0 && !process.argv.includes('--force')) {
  console.log(
    `${DOMAIN} already has ${site.storedEvents} events. Use --force to add more.`,
  )
  console.log(`Site key: ${site.key}`)
  storage.close()
  process.exit(0)
}

const salts = new SaltService(storage)
const rateLimiter = new RateLimiter({
  windowMs: 60_000,
  suspectAfter: 1000,
  rejectAfter: 100_000,
})
const deps = { storage, salts, rateLimiter }
const origin = `http://${DOMAIN}:8787`
const nowMs = Date.now()
let sent = 0

async function send(
  body: Record<string, unknown>,
  ts: number,
  visitor: { ip: string; ua: string; country: string | null },
  asOrigin: string | null = origin,
) {
  const r = await collect(
    {
      body: JSON.stringify({ site: site?.key, ...body }),
      origin: asOrigin,
      ip: visitor.ip,
      userAgent: visitor.ua,
      country: visitor.country,
      nowMs: Math.min(ts, nowMs),
    },
    deps,
  )
  if (r.ok) sent += 1
}

const randomIp = () =>
  `${198 + Math.floor(rand() * 3)}.51.${Math.floor(rand() * 250)}.${1 + Math.floor(rand() * 250)}`

for (let d = DAYS - 1; d >= 0; d--) {
  const dayStart = Math.floor(nowMs / DAY_MS) * DAY_MS - d * DAY_MS
  const dow = new Date(dayStart).getUTCDay()
  const growth = 0.6 + ((DAYS - d) / DAYS) * 0.8
  const visitors = Math.round(
    (dow === 0 || dow === 6 ? 40 : 70) * growth * (0.8 + rand() * 0.4),
  )
  const events: (() => Promise<void>)[] = []
  for (let v = 0; v < visitors; v++) {
    const bot = rand() < 0.08
    const visitor = {
      ip: randomIp(),
      ua: bot ? pick(BOT_UAS) : weighted(UAS),
      country: bot ? 'US' : weighted(COUNTRIES),
    }
    let ts =
      dayStart +
      Math.floor(
        rand() *
          (d === 0
            ? Math.max(60_000, nowMs - dayStart - 3_600_000)
            : DAY_MS - 3_600_000),
      )
    const referrer = weighted(REFERRERS)
    const views = bot ? 1 : 1 + Math.floor(rand() ** 2 * 5)
    for (let p = 0; p < views; p++) {
      const url =
        p === 0 && !bot && rand() < 0.15
          ? `${weighted(PAGES)}?utm_source=newsletter&utm_medium=email`
          : weighted(PAGES)
      const at = ts
      const first = p === 0
      events.push(() =>
        send(
          { type: 'pageview', url, ...(first && referrer ? { referrer } : {}) },
          at,
          visitor,
        ),
      )
      ts += 20_000 + Math.floor(rand() * 240_000)
    }
    if (!bot && rand() < 0.35) {
      const name = weighted(EVENTS.map(([n, w]) => [n, w] as const))
      const at = ts
      events.push(() =>
        send({ type: 'event', url: '/swap', name }, at, visitor),
      )
    }
  }
  // Same-day events in time order is not required (the day's salt is the same),
  // and days run oldest to newest so each new day prunes the one before.
  for (const run of events) await run()
}

// A little traffic from another domain's page using this key: refused, not stored.
await send(
  { type: 'pageview', url: '/' },
  nowMs,
  { ip: randomIp(), ua: UAS[0][0], country: 'US' },
  'https://not-the-site.example',
)

const after = await storage.getSite(tenant, site.id)
console.log(
  `Seeded ${sent} events for ${DOMAIN} (${after?.storedEvents ?? 0} stored in total).`,
)
console.log(`Site key: ${site.key}`)
storage.close()
