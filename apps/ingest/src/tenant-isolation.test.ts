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
    const paths: [string, string?, unknown?][] = [
      [`/sites/${idB()}`],
      [`/sites/${idB()}/summary?${RANGE}`],
      [`/sites/${idB()}/timeseries?${RANGE}`],
      [`/sites/${idB()}/breakdown?${RANGE}&dimension=page`],
      [`/sites/${idB()}/events?${RANGE}`],
      [`/sites/${idB()}/sparkline`],
      [`/sites/${idB()}/verify`, 'POST'],
      [`/sites/${idB()}/regenerate-key`, 'POST'],
      [
        `/sites/${idB()}/erase`,
        'POST',
        {
          scope: 'range',
          confirm: 'b.example.org',
          from: '2026-12-01',
          to: '2026-12-07',
        },
      ],
      [`/sites/${idB()}`, 'DELETE', { confirm: 'b.example.org' }],
    ]
    for (const [path, method, body] of paths) {
      const res = await h.api(path, {
        as: 'a',
        ...(method ? { method } : {}),
        ...(body === undefined ? {} : { body }),
      })
      expect(res.status, `${method ?? 'GET'} ${path}`).toBe(404)
      expect(await res.text(), path).not.toContain('secret-b')
    }
    // and nothing of B was touched
    const site = await h.storage.getSite('t_b', idB())
    expect(site?.storedEvents).toBe(2)
    expect(site?.key).toBe(h.sites.b?.key)
  })

  it('the same calls work for the owner (so the 404s are not a broken route)', async () => {
    for (const path of [
      `/sites/${idB()}`,
      `/sites/${idB()}/summary?${RANGE}`,
      `/sites/${idB()}/events?${RANGE}`,
    ]) {
      expect((await h.api(path, { as: 'b' })).status, path).toBe(200)
    }
    const rows = await (
      await h.api(`/sites/${idB()}/breakdown?${RANGE}&dimension=page`, {
        as: 'b',
      })
    ).json()
    expect(rows).toEqual([expect.objectContaining({ key: '/secret-b' })])
  })

  it("lists only the caller's sites, members and tenant", async () => {
    const sites = (await (await h.api('/sites')).json()) as { id: string }[]
    expect(sites.map((s) => s.id)).toEqual(['s_a'])
    const tenant = (await (await h.api('/tenant')).json()) as {
      tenant: { id: string }
      members: { email: string }[]
    }
    expect(tenant.tenant.id).toBe('t_a')
    expect(tenant.members.map((m) => m.email).sort()).toEqual([
      'a-member@example.org',
      'a@example.org',
    ])
  })

  it("A's statistics never include B's events", async () => {
    const rows = await (
      await h.api(`/sites/s_a/breakdown?${RANGE}&dimension=page`)
    ).json()
    expect(rows).toEqual([expect.objectContaining({ key: '/page-a' })])
    expect(await (await h.api(`/sites/s_a/events?${RANGE}`)).json()).toEqual([])
  })

  it('tenant A cannot change or remove a member of tenant B', async () => {
    const role = await h.api('/members/u_b', {
      method: 'PATCH',
      body: { role: 'member' },
    })
    expect(role.status).toBe(404)
    const remove = await h.api('/members/u_b', { method: 'DELETE' })
    expect(remove.status).toBe(404)
    expect((await h.storage.userById('u_b'))?.role).toBe('owner')
  })

  it('refuses requests without a valid session', async () => {
    for (const cookie of [
      undefined,
      'n101_session=wrong',
      'n101_session=',
      'other=sess-a',
    ]) {
      const res = await h.api('/sites', {
        as: null,
        ...(cookie ? { cookie } : {}),
      })
      expect(res.status, String(cookie)).toBe(401)
    }
  })

  it('a session of a deleted or unfinished account is refused', async () => {
    await h.storage.deleteUser('u_a-member')
    expect((await h.api('/sites', { as: 'a-member' })).status).toBe(401)
  })

  it('an expired session is refused', async () => {
    h.clock.now += 15 * 86_400_000
    expect((await h.api('/sites')).status).toBe(401)
  })

  it('the same domain can exist in two tenants without mixing data', async () => {
    const mine = await h.api('/sites', {
      method: 'POST',
      as: 'b',
      body: { domain: 'a.example.org' },
    })
    expect(mine.status).toBe(201)
    const created = (await mine.json()) as { key: string; id: string }
    expect(created.key).not.toBe(h.sites.a?.key)
    const rows = await (
      await h.api(`/sites/${created.id}/breakdown?${RANGE}&dimension=page`, {
        as: 'b',
      })
    ).json()
    expect(rows).toEqual([])
  })
})
