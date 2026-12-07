import { describe, expect, it } from 'vitest'
import { ApiError, ApiRepository } from './api-repository'

interface Call {
  url: string
  method: string
  credentials: RequestCredentials | undefined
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
      credentials: init?.credentials,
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
      refreshMs: 5000,
    })
    expect(custom.refreshMs).toBe(5000)
  })

  it('sends the session cookie with every call and parses sites', async () => {
    const { repo: r, calls } = repo(() => ({ json: [site] }))
    expect(await r.listSites()).toEqual([site])
    expect(calls[0]).toMatchObject({
      url: 'http://api.test/api/sites',
      method: 'GET',
      credentials: 'include',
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

describe('ApiRepository changes', () => {
  const member = {
    id: 'u_2',
    name: 'Grace',
    email: 'grace@example.org',
    role: 'owner',
    status: 'active',
  }
  const invited = { ...member, id: 'i_1', status: 'invited', role: 'member' }

  it('is live, unlike the demo', () => {
    expect(repo(() => ({})).repo.liveActions).toBe(true)
  })

  it('invites, and returns the one-time link', async () => {
    const { repo: r, calls } = repo(() => ({
      status: 201,
      json: { member: invited, link: 'http://localhost:3000/join?token=abc' },
    }))
    const res = await r.inviteMember({
      email: 'grace@example.org',
      role: 'member',
    })
    expect(res.link).toContain('/join?token=')
    expect(calls[0]).toMatchObject({
      url: 'http://api.test/api/members/invites',
      method: 'POST',
      body: '{"email":"grace@example.org","role":"member"}',
    })
  })

  it('resends, changes role and removes with the right verbs and paths', async () => {
    const { repo: r, calls } = repo((url) =>
      url.endsWith('/resend')
        ? { json: { member: invited, link: 'http://x/join?token=n' } }
        : { json: member },
    )
    await r.resendInvite('i_1')
    await r.changeRole('u_2', 'owner')
    await r.removeMember('u_2')
    expect(
      calls.map(
        (c) => `${c.method} ${c.url.replace('http://api.test/api', '')}`,
      ),
    ).toEqual([
      'POST /members/i_1/resend',
      'PATCH /members/u_2',
      'DELETE /members/u_2',
    ])
    expect(calls[1]?.body).toBe('{"role":"owner"}')
  })

  it('regenerates a key, deletes a site, erases data and deletes the organization', async () => {
    const { repo: r, calls } = repo((url) => {
      if (url.endsWith('/regenerate-key')) return { json: site }
      if (url.endsWith('/erase')) return { json: { deleted: 7 } }
      return { json: {} }
    })
    expect((await r.regenerateSiteKey('s_1')).domain).toBe('shop.example.com')
    await r.deleteSite('s_1', 'shop.example.com')
    expect(
      await r.eraseData('s_1', {
        scope: 'path',
        confirm: 'shop.example.com',
        prefix: '/a/',
      }),
    ).toEqual({ deleted: 7 })
    await r.eraseData('s_1', {
      scope: 'range',
      confirm: 'shop.example.com',
      from: '2026-12-01',
      to: '2026-12-02',
    })
    await r.deleteOrganization('Acme')
    expect(
      calls.map(
        (c) => `${c.method} ${c.url.replace('http://api.test/api', '')}`,
      ),
    ).toEqual([
      'POST /sites/s_1/regenerate-key',
      'DELETE /sites/s_1',
      'POST /sites/s_1/erase',
      'POST /sites/s_1/erase',
      'DELETE /tenant',
    ])
    expect(calls[1]?.body).toBe('{"confirm":"shop.example.com"}')
    expect(calls[2]?.body).toBe(
      '{"scope":"path","confirm":"shop.example.com","prefix":"/a/"}',
    )
    expect(calls[4]?.body).toBe('{"confirm":"Acme"}')
  })

  it('shows the reason the service refused a change', async () => {
    const { repo: r } = repo(() => ({
      status: 409,
      json: { error: 'An organization needs at least one owner.' },
    }))
    await expect(r.changeRole('u_1', 'member')).rejects.toThrow(
      'at least one owner',
    )
  })
})

describe('ApiRepository signed-out handling', () => {
  function signedOut(path: string) {
    let calls = 0
    const fetchImpl = (() =>
      Promise.resolve(
        new Response('{"error":"Unauthorized."}', { status: 401 }),
      )) as unknown as typeof fetch
    const r = new ApiRepository({
      baseUrl: 'http://x',
      fetch: fetchImpl,
      onUnauthorized: () => {
        calls += 1
      },
    })
    return { r, path, count: () => calls }
  }

  it('tells the app when a data request finds the session gone', async () => {
    const { r, count } = signedOut('/sites')
    await expect(r.listSites()).rejects.toThrow('Unauthorized')
    expect(count()).toBe(1)
  })

  it('does not treat a refused change as a reason to sign out twice', async () => {
    const { r, count } = signedOut('/members')
    await expect(r.removeMember('u_1')).rejects.toThrow()
    expect(count()).toBe(1)
  })
})
