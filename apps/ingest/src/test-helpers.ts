import { createApp } from './app.ts'
import type { AppDeps } from './context.ts'
import { DEFAULT_RATE_LIMIT, RateLimiter } from './rate-limit.ts'
import type { RateLimitOptions } from './rate-limit.ts'
import { SaltService } from './salts.ts'
import { scryptHasher } from './scrypt-hasher.ts'
import { encryptSecret } from './secrets.ts'
import { D1TestStorage } from './d1-test-storage.ts'
import { SqliteStorage } from './sqlite-storage.ts'
import type { SiteRecord, Storage, UserRecord } from './storage.ts'
import { stepOf, totpCode } from './totp.ts'
import { devVerifier } from './verifier.ts'
import { sha256Hex } from './visitor-key.ts'

/** A realistic desktop Safari user agent. Tests pass their own when they need to. */
export const SAFARI =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15'

/** A 56-character, strkey-shaped address (pattern only, not a real account). */
export const fakeAddress = (lead: 'G' | 'S' | 'C') =>
  `${lead}${'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567ABCDEFGHIJKLMNOPQRSTUVWXYZ'.slice(0, 55)}`

export const T0 = Date.UTC(2026, 11, 7, 10, 0, 0) // 2026-12-07 10:00 UTC

export const PORTAL = 'http://localhost:3000'
export const TEST_SECRET_KEY =
  '00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff'
export const PASSWORD = 'correct horse battery staple'
export const TOTP_SECRET = 'JBSWY3DPEHPK3PXP'

/** Who a request is made as: a signed-in test user, or nobody. */
export type Actor = 'a' | 'a-member' | 'b' | null

/** Fast to hash, same code path as production. */
export const testHasher = scryptHasher({ N: 1 << 10, r: 8, p: 1 })

/** Storage under test, with a way to read every stored row. */
export type TestStorage = Storage & {
  dump: () => Record<string, Record<string, string | number | null>[]>
  columns: () => Record<string, string[]>
}

/** `TEST_STORAGE=d1` runs the suite on D1Storage (d1-test-storage.ts) instead of SQLite. */
export const newTestStorage = (): TestStorage =>
  process.env.TEST_STORAGE === 'd1'
    ? new D1TestStorage()
    : new SqliteStorage(':memory:')

export interface Harness {
  app: ReturnType<typeof createApp>
  storage: TestStorage
  salts: SaltService
  deps: AppDeps
  /** Move the injected clock. */
  clock: { now: number }
  /** Session cookie tokens of the test users. */
  tokens: Record<'a' | 'a-member' | 'b', string>
  users: Record<'a' | 'a-member' | 'b', UserRecord>
  sites: Record<string, SiteRecord>
  /** Browser-style POST /e. */
  send: (
    body: Record<string, unknown> | string,
    opts?: {
      origin?: string | null
      ua?: string
      ip?: string
      headers?: Record<string, string>
    },
  ) => Promise<Response>
  /** API call as a signed-in user (default: owner of tenant A). */
  api: (
    path: string,
    opts?: {
      as?: Actor
      cookie?: string
      method?: string
      body?: unknown
      origin?: string | null
      ip?: string
    },
  ) => Promise<Response>
}

export async function harness(
  opts: {
    rate?: RateLimitOptions
    authRate?: RateLimitOptions
    trustProxy?: boolean
    enableDemo?: boolean
    demoEmail?: string | null
  } = {},
): Promise<Harness> {
  const storage = newTestStorage()
  const clock = { now: T0 }
  const sites: Record<string, SiteRecord> = {}
  const tokens = { a: 'sess-a', 'a-member': 'sess-a-member', b: 'sess-b' }
  const users = {} as Harness['users']

  const make = async (
    key: 'a' | 'a-member' | 'b',
    tenantId: string,
    role: 'owner' | 'member',
  ) => {
    const user: UserRecord = {
      id: `u_${key}`,
      tenantId,
      name: `User ${key}`,
      email: `${key}@example.org`,
      passwordHash: await testHasher.hash(PASSWORD),
      role,
      totpSecretEnc: await encryptSecret(TEST_SECRET_KEY, TOTP_SECRET),
      totpEnabled: false,
      totpLastStep: null,
      createdAt: T0 - 86_400_000,
    }
    await storage.createUser(user)
    await storage.enableTotp(user.id, 0)
    users[key] = { ...user, totpEnabled: true, totpLastStep: 0 }
    await storage.createSession({
      idHash: await sha256Hex(tokens[key]),
      userId: user.id,
      tenantId,
      createdAt: T0,
      expiresAt: T0 + 14 * 86_400_000,
    })
  }

  for (const [n, name] of [
    ['a', 'Tenant A'],
    ['b', 'Tenant B'],
  ] as const) {
    await storage.createTenant({ id: `t_${n}`, name, createdAt: '2026-12-01' })
    sites[n] = await storage.addSite({
      id: `s_${n}`,
      tenantId: `t_${n}`,
      key: `st_site${n.toUpperCase()}00001`,
      domain: `${n}.example.org`,
      name: null,
      status: 'verified',
      createdAt: '2026-12-01',
      verificationToken: `verify${n}`,
    })
  }
  await make('a', 't_a', 'owner')
  await make('a-member', 't_a', 'member')
  await make('b', 't_b', 'owner')

  const salts = new SaltService(storage)
  const deps: AppDeps = {
    storage,
    salts,
    rateLimiter: new RateLimiter(opts.rate ?? DEFAULT_RATE_LIMIT),
    authLimiter: new RateLimiter(
      opts.authRate ?? {
        windowMs: 15 * 60_000,
        suspectAfter: 10,
        rejectAfter: 10,
      },
    ),
    hasher: testHasher,
    secretKey: TEST_SECRET_KEY,
    tracker: {
      version: '1.0.0',
      get: async (v) =>
        v === '1.0.0'
          ? { code: '/* tracker */', integrity: 'sha384-test' }
          : null,
    },
    verifier: devVerifier,
    clock: () => clock.now,
    portalOrigins: [PORTAL],
    portalUrl: PORTAL,
    cookieSecure: false,
    trustProxy: opts.trustProxy ?? false,
    enableDemo: opts.enableDemo ?? true,
    demoEmail: opts.demoEmail ?? null,
  }
  const app = createApp(deps)

  return {
    app,
    storage,
    salts,
    deps,
    clock,
    tokens,
    users,
    sites,
    send: (body, o = {}) => {
      const headers: Record<string, string> = {
        'user-agent': o.ua ?? SAFARI,
        ...o.headers,
      }
      const origin = o.origin === undefined ? 'https://a.example.org' : o.origin
      if (origin !== null) headers.origin = origin
      return Promise.resolve(
        app.request(
          '/e',
          {
            method: 'POST',
            headers,
            body: typeof body === 'string' ? body : JSON.stringify(body),
          },
          { incoming: { socket: { remoteAddress: o.ip ?? '198.51.100.7' } } },
        ),
      )
    },
    api: (path, o = {}) => {
      const headers: Record<string, string> = {}
      const as = o.as === undefined ? 'a' : o.as
      const cookie = o.cookie ?? (as ? `n101_session=${tokens[as]}` : undefined)
      if (cookie) headers.cookie = cookie
      const method = o.method ?? 'GET'
      if (o.body !== undefined) headers['content-type'] = 'application/json'
      // Browsers send Origin on every request that changes something.
      const origin = o.origin === undefined ? PORTAL : o.origin
      if (origin !== null && method !== 'GET') headers.origin = origin
      return Promise.resolve(
        app.request(
          `/api${path}`,
          {
            method,
            headers,
            ...(o.body === undefined ? {} : { body: JSON.stringify(o.body) }),
          },
          { incoming: { socket: { remoteAddress: o.ip ?? '203.0.113.5' } } },
        ),
      )
    },
  }
}

export const pageview = (site: SiteRecord | undefined, url = '/') => ({
  site: site?.key,
  type: 'pageview',
  url,
})

/** The code an authenticator app would show right now for a known secret. */
export const codeNow = (secret: string, nowMs: number) =>
  totpCode(secret, stepOf(nowMs))
