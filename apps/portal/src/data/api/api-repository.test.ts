import { describe, expect, it } from 'vitest'
import { ApiError, ApiRepository } from './api-repository'

interface Call {
  url: string
  method: string
  auth: string | null
  body: string | undefined
}

function repo(
  respond: (url: string) => { status?: number; json?: unknown } | 'network',
) {
  const calls: Call[] = []
  const fetchImpl = ((url: string, init?: RequestInit) => {
    calls.push({
      url,
      method: init?.method ?? 'GET',
      auth: new Headers(init?.headers).get('authorization'),
      body: typeof init?.body === 'string' ? init.body : undefined,
    })
    const r = respond(url)
    if (r === 'network') return Promise.reject(new TypeError('fetch failed'))
    return Promise.resolve(
      new Response(JSON.stringify(r.json ?? {}), { status: r.status ?? 200 }),
    )
  }) as typeof fetch
  return {
    calls,
    repo: new ApiRepository({
      baseUrl: 'http://api.test/',
      token: 'secret-token',
      fetch: fetchImpl,
    }),
  }
}

const site = {
  id: 's_1',
  key: 'st_abc12345',
  domain: 'shop.example.com',
  name: null,
  status: 'pending',
  createdAt: '2026-12-01',
  verificationToken: 'tok',
  firstEventAt: null,
  storedEvents: 0,
}
const q = {
  siteId: 's_1',
  from: '2026-12-01',
  to: '2026-12-07',
  trust: 'all',
} as const

describe('ApiRepository', () => {
  it('has its own cache id', () => {
    expect(repo(() => ({})).repo.id).toBe('api')
  })

  it('refreshes statistics every 15 seconds unless told otherwise', () => {
    expect(repo(() => ({})).repo.refreshMs).toBe(15_000)
    const custom = new ApiRepository({
      baseUrl: 'http://x',
      token: 't',
      refreshMs: 5000,
    })
    expect(custom.refreshMs).toBe(5000)
  })

  it('sends the token and parses sites', async () => {
    const { repo: r, calls } = repo(() => ({ json: [site] }))
    expect(await r.listSites()).toEqual([site])
    expect(calls[0]).toMatchObject({
      url: 'http://api.test/api/sites',
      method: 'GET',
      auth: 'Bearer secret-token',
    })
  })

  it('posts a new site as JSON', async () => {
    const { repo: r, calls } = repo(() => ({ json: site, status: 201 }))
    await r.addSite({ domain: 'shop.example.com' })
    expect(calls[0]).toMatchObject({
      method: 'POST',
      url: 'http://api.test/api/sites',
      body: '{"domain":"shop.example.com"}',
    })
  })

  it('returns null for a missing site and rethrows other errors', async () => {
    expect(
      await repo(() => ({ status: 404, json: { error: 'x' } })).repo.getSite(
        's_x',
      ),
    ).toBeNull()
    await expect(
      repo(() => ({ status: 500, json: { error: 'boom' } })).repo.getSite(
        's_x',
      ),
    ).rejects.toThrow('boom')
  })

  it('builds the statistics URLs', async () => {
    const { repo: r, calls } = repo((url) => ({
      json: url.includes('summary')
        ? {
            current: {
              pageViews: 1,
              uniqueVisitors: 1,
              visits: 1,
              bounceRate: 0,
              avgSessionSeconds: 0,
            },
            previous: null,
            uniqueVisitorsMode: 'avg-daily',
            suspect: { pageViews: 0, verifiedPageViews: 1, sharePct: 0 },
          }
        : [],
    }))
    await r.getSummary(q)
    await r.getTimeseries(q)
    await r.getBreakdown({ ...q, dimension: 'country' })
    await r.listEvents(q)
    await r.getSiteSparkline('s_1')
    expect(calls.map((c) => c.url)).toEqual([
      'http://api.test/api/sites/s_1/summary?from=2026-12-01&to=2026-12-07&trust=all',
      'http://api.test/api/sites/s_1/timeseries?from=2026-12-01&to=2026-12-07&trust=all',
      'http://api.test/api/sites/s_1/breakdown?from=2026-12-01&to=2026-12-07&trust=all&dimension=country',
      'http://api.test/api/sites/s_1/events?from=2026-12-01&to=2026-12-07&trust=all',
      'http://api.test/api/sites/s_1/sparkline',
    ])
  })

  it('encodes the site id', async () => {
    const { repo: r, calls } = repo(() => ({ json: site }))
    await r.verifySite('a/b c').catch(() => undefined)
    expect(calls[0]?.url).toBe('http://api.test/api/sites/a%2Fb%20c/verify')
  })

  it('rejects a response that does not match the schema', async () => {
    const { repo: r } = repo(() => ({ json: [{ ...site, status: 'weird' }] }))
    await expect(r.listSites()).rejects.toThrow()
  })

  it('reports an unreachable service plainly', async () => {
    const err = await repo(() => 'network')
      .repo.listSites()
      .catch((e: unknown) => e)
    expect(err).toBeInstanceOf(ApiError)
    expect((err as ApiError).message).toContain('http://api.test')
  })

  it('uses the plain status when the error body is not JSON', async () => {
    const fetchImpl = (() =>
      Promise.resolve(
        new Response('<html>', { status: 502 }),
      )) as unknown as typeof fetch
    const r = new ApiRepository({
      baseUrl: 'http://x',
      token: 't',
      fetch: fetchImpl,
    })
    await expect(r.listSites()).rejects.toThrow('answered 502')
  })

  it('reads the tenant and its members', async () => {
    const { repo: r } = repo(() => ({
      json: {
        tenant: { id: 't_1', name: 'Acme' },
        members: [
          {
            id: 'u_1',
            name: 'Ada',
            email: 'ada@example.org',
            role: 'owner',
            status: 'active',
          },
        ],
      },
    }))
    expect((await r.getTenant()).members[0]?.role).toBe('owner')
  })
})
