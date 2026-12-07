import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { harness, pageview } from './test-helpers.ts'
import type { Harness } from './test-helpers.ts'

let h: Harness
const RANGE = 'from=2026-12-01&to=2026-12-07&trust=all'

beforeEach(async () => {
  h = await harness()
  await h.send(pageview(h.sites.b, '/secret-b'), {
    origin: 'https://b.example.org',
  })
  await h.send(
    { ...pageview(h.sites.b), type: 'event', name: 'b_event' },
    { origin: 'https://b.example.org' },
  )
  await h.send(pageview(h.sites.a, '/page-a'))
})
afterEach(() => h.storage.close())

describe('tenant isolation', () => {
  const idB = () => h.sites.b?.id ?? ''

  it("tenant A gets 404 on every endpoint for tenant B's site", async () => {
    const paths: [string, string?][] = [
      [`/sites/${idB()}`],
      [`/sites/${idB()}/summary?${RANGE}`],
      [`/sites/${idB()}/timeseries?${RANGE}`],
      [`/sites/${idB()}/breakdown?${RANGE}&dimension=page`],
      [`/sites/${idB()}/events?${RANGE}`],
      [`/sites/${idB()}/sparkline`],
      [`/sites/${idB()}/verify`, 'POST'],
    ]
    for (const [path, method] of paths) {
      const res = await h.api(path, {
        token: h.tokens.a,
        ...(method ? { method } : {}),
      })
      expect(res.status, path).toBe(404)
      expect(await res.text(), path).not.toContain('secret-b')
    }
  })

  it('the same calls work for the owner (so the 404s are not a broken route)', async () => {
    for (const path of [
      `/sites/${idB()}`,
      `/sites/${idB()}/summary?${RANGE}`,
      `/sites/${idB()}/events?${RANGE}`,
    ]) {
      expect((await h.api(path, { token: h.tokens.b })).status, path).toBe(200)
    }
    const rows = await (
      await h.api(`/sites/${idB()}/breakdown?${RANGE}&dimension=page`, {
        token: h.tokens.b,
      })
    ).json()
    expect(rows).toEqual([expect.objectContaining({ key: '/secret-b' })])
  })

  it("lists only the caller's sites and members", async () => {
    const sites = (await (await h.api('/sites')).json()) as { id: string }[]
    expect(sites.map((s) => s.id)).toEqual(['s_a'])
    const tenant = (await (await h.api('/tenant')).json()) as {
      tenant: { id: string }
      members: { email: string }[]
    }
    expect(tenant.tenant.id).toBe('t_a')
    expect(tenant.members.map((m) => m.email)).toEqual(['a@example.org'])
  })

  it("A's statistics never include B's events", async () => {
    const rows = await (
      await h.api(`/sites/s_a/breakdown?${RANGE}&dimension=page`)
    ).json()
    expect(rows).toEqual([expect.objectContaining({ key: '/page-a' })])
    expect(await (await h.api(`/sites/s_a/events?${RANGE}`)).json()).toEqual([])
  })

  it('refuses requests without a valid token', async () => {
    for (const token of [null, 'wrong', '']) {
      expect((await h.api('/sites', { token })).status).toBe(401)
    }
    const noScheme = await h.app.request('/api/sites', {
      headers: { authorization: h.tokens.a ?? '' },
    })
    expect(noScheme.status).toBe(401)
  })

  it('the same domain can exist in two tenants without mixing data', async () => {
    const mine = await h.api('/sites', {
      method: 'POST',
      token: h.tokens.b,
      body: { domain: 'a.example.org' },
    })
    expect(mine.status).toBe(201)
    const created = (await mine.json()) as { key: string; id: string }
    expect(created.key).not.toBe(h.sites.a?.key)
    // events for A's key do not appear under B's new site
    const rows = await (
      await h.api(`/sites/${created.id}/breakdown?${RANGE}&dimension=page`, {
        token: h.tokens.b,
      })
    ).json()
    expect(rows).toEqual([])
  })
})
