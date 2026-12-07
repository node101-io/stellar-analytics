import { createApp } from './app.ts'
import type { AppDeps } from './app.ts'
import { DEFAULT_RATE_LIMIT, RateLimiter } from './rate-limit.ts'
import type { RateLimitOptions } from './rate-limit.ts'
import { SaltService } from './salts.ts'
import { SqliteStorage } from './sqlite-storage.ts'
import type { SiteRecord } from './storage.ts'
import { devVerifier } from './verifier.ts'
import { sha256Hex } from './visitor-key.ts'

/** A realistic desktop Safari user agent. Tests pass their own when they need to. */
export const SAFARI =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15'

/** A 56-character, strkey-shaped address (pattern only, not a real account). */
export const fakeAddress = (lead: 'G' | 'S' | 'C') =>
  `${lead}${'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567ABCDEFGHIJKLMNOPQRSTUVWXYZ'.slice(0, 55)}`

export const T0 = Date.UTC(2026, 11, 7, 10, 0, 0) // 2026-12-07 10:00 UTC

export interface Harness {
  app: ReturnType<typeof createApp>
  storage: SqliteStorage
  salts: SaltService
  deps: AppDeps
  /** Move the injected clock. */
  clock: { now: number }
  tokens: Record<string, string>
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
  /** Authenticated API call. */
  api: (
    path: string,
    opts?: { token?: string | null; method?: string; body?: unknown },
  ) => Promise<Response>
}

export async function harness(
  opts: {
    rate?: RateLimitOptions
    trustProxy?: boolean
    enableDemo?: boolean
  } = {},
): Promise<Harness> {
  const storage = new SqliteStorage(':memory:')
  const clock = { now: T0 }
  const tokens: Record<string, string> = { a: 'token-a', b: 'token-b' }
  const sites: Record<string, SiteRecord> = {}

  for (const [n, name] of [
    ['a', 'Tenant A'],
    ['b', 'Tenant B'],
  ] as const) {
    await storage.createTenant({
      id: `t_${n}`,
      name,
      tokenHash: await sha256Hex(tokens[n] ?? ''),
      members: [
        {
          id: `u_${n}`,
          name: `Owner ${n}`,
          email: `${n}@example.org`,
          role: 'owner',
        },
      ],
    })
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

  const salts = new SaltService(storage)
  const deps: AppDeps = {
    storage,
    salts,
    rateLimiter: new RateLimiter(opts.rate ?? DEFAULT_RATE_LIMIT),
    tracker: {
      version: '1.0.0',
      get: async (v) =>
        v === '1.0.0'
          ? { code: '/* tracker */', integrity: 'sha384-test' }
          : null,
    },
    verifier: devVerifier,
    clock: () => clock.now,
    portalOrigins: ['http://localhost:3000'],
    trustProxy: opts.trustProxy ?? false,
    enableDemo: opts.enableDemo ?? true,
  }
  const app = createApp(deps)

  return {
    app,
    storage,
    salts,
    deps,
    clock,
    tokens,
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
      const token = o.token === undefined ? tokens.a : o.token
      if (token) headers.authorization = `Bearer ${token}`
      if (o.body !== undefined) headers['content-type'] = 'application/json'
      return Promise.resolve(
        app.request(`/api${path}`, {
          method: o.method ?? 'GET',
          headers,
          ...(o.body === undefined ? {} : { body: JSON.stringify(o.body) }),
        }),
      )
    },
  }
}

export const pageview = (site: SiteRecord | undefined, url = '/') => ({
  site: site?.key,
  type: 'pageview',
  url,
})
