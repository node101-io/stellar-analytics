import type { EraseResult, Site } from '@n101/schemas'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { harness } from './test-helpers.ts'
import type { Harness } from './test-helpers.ts'

let h: Harness
beforeEach(async () => {
  h = await harness()
})
afterEach(() => h.storage.close())

const DAY = 86_400_000
const json = async <T>(res: Response) => (await res.json()) as T
const send = (
  url: string,
  key = h.sites.a?.key,
  type = 'pageview',
  extra = {},
) => h.send({ site: key, type, url, ...extra })
const count = async (siteId = 's_a') =>
  (await h.storage.getSite('t_a', siteId))?.storedEvents ?? -1

describe('who may change a site', () => {
  it('members can read but not add, verify, regenerate, erase or delete', async () => {
    expect((await h.api('/sites', { as: 'a-member' })).status).toBe(200)
    expect((await h.api('/sites/s_a', { as: 'a-member' })).status).toBe(200)
    const attempts: [string, string, unknown?][] = [
      ['/sites', 'POST', { domain: 'x.example.com' }],
      ['/sites/s_a/verify', 'POST'],
      ['/sites/s_a/regenerate-key', 'POST'],
      [
        '/sites/s_a/erase',
        'POST',
        { scope: 'path', confirm: 'a.example.org', prefix: '/' },
      ],
      ['/sites/s_a', 'DELETE', { confirm: 'a.example.org' }],
    ]
    for (const [path, method, body] of attempts) {
      const res = await h.api(path, {
        as: 'a-member',
        method,
        ...(body === undefined ? {} : { body }),
      })
      expect(res.status, `${method} ${path}`).toBe(403)
    }
    expect(await count()).toBe(0)
  })
})

describe('regenerate the site key', () => {
  it('gives a new key, kills the old one at once, and keeps the data', async () => {
    await send('/before')
    const oldKey = h.sites.a?.key
    const res = await h.api('/sites/s_a/regenerate-key', { method: 'POST' })
    expect(res.status).toBe(200)
    const site = await json<Site>(res)
    expect(site.key).toMatch(/^st_[A-Za-z0-9]{8}$/)
    expect(site.key).not.toBe(oldKey)
    expect(site.storedEvents).toBe(1)
    expect((await send('/old', oldKey)).status).toBe(404)
    expect((await send('/new', site.key)).status).toBe(202)
    expect(await count()).toBe(2)
    expect(site.domain).toBe('a.example.org')
  })
})

describe('erase data', () => {
  const erase = (body: unknown, as: 'a' | 'a-member' = 'a') =>
    h.api('/sites/s_a/erase', { method: 'POST', as, body })

  async function seed() {
    // 2026-12-05, 06 and 07 (the clock starts at 2026-12-07 10:00)
    for (const [offset, url] of [
      [-2, '/account/{x}'],
      [-1, '/pricing'],
      [0, '/pricing'],
      [0, '/account/G1'],
      [0, '/a%b'],
      [0, '/axb'],
    ] as const) {
      h.clock.now = Date.UTC(2026, 11, 7, 10) + offset * DAY
      await send(url, h.sites.a?.key, 'pageview', {})
    }
    h.clock.now = Date.UTC(2026, 11, 7, 10)
  }

  it('removes a time range, day ends included, and nothing outside it', async () => {
    await seed()
    expect(await count()).toBe(6)
    const res = await erase({
      scope: 'range',
      confirm: 'a.example.org',
      from: '2026-12-06',
      to: '2026-12-06',
    })
    expect(await json<EraseResult>(res)).toEqual({ deleted: 1 })
    expect(await count()).toBe(5)
    const left = await erase({
      scope: 'range',
      confirm: 'a.example.org',
      from: '2026-12-05',
      to: '2026-12-07',
    })
    expect(await json<EraseResult>(left)).toEqual({ deleted: 5 })
    expect(await count()).toBe(0)
  })

  it('removes by path prefix, matching wildcard characters literally', async () => {
    await seed()
    const res = await erase({
      scope: 'path',
      confirm: 'a.example.org',
      prefix: '/a%',
    })
    expect(await json<EraseResult>(res)).toEqual({ deleted: 1 }) // only "/a%b", not "/axb"
    const accounts = await erase({
      scope: 'path',
      confirm: 'a.example.org',
      prefix: '/account/',
    })
    expect((await json<EraseResult>(accounts)).deleted).toBe(2)
    expect(await count()).toBe(3)
  })

  it('never touches another site, even with the same path', async () => {
    await seed()
    await h.send(
      { site: h.sites.b?.key, type: 'pageview', url: '/pricing' },
      { origin: 'https://b.example.org' },
    )
    await erase({ scope: 'path', confirm: 'a.example.org', prefix: '/' })
    expect(await count('s_a')).toBe(0)
    expect((await h.storage.getSite('t_b', 's_b'))?.storedEvents).toBe(1)
  })

  it('needs the domain typed exactly, and a valid scope', async () => {
    await seed()
    expect(
      (
        await erase({
          scope: 'path',
          confirm: 'wrong.example.org',
          prefix: '/',
        })
      ).status,
    ).toBe(400)
    expect((await erase({ scope: 'path', prefix: '/' })).status).toBe(400)
    expect(
      (
        await erase({
          scope: 'path',
          confirm: 'a.example.org',
          prefix: 'no-slash',
        })
      ).status,
    ).toBe(400)
    expect(
      (
        await erase({
          scope: 'range',
          confirm: 'a.example.org',
          from: '2026-12-07',
          to: '2026-12-01',
        })
      ).status,
    ).toBe(400)
    expect(
      (await erase({ scope: 'everything', confirm: 'a.example.org' })).status,
    ).toBe(400)
    expect(await count()).toBe(6)
  })

  it('writes an audit entry with counts and scope, nothing personal', async () => {
    await seed()
    await erase({
      scope: 'range',
      confirm: 'a.example.org',
      from: '2026-12-05',
      to: '2026-12-05',
    })
    await erase({
      scope: 'path',
      confirm: 'a.example.org',
      prefix: '/account/',
    })
    const log = h.storage.dump().audit_log ?? []
    expect(log.map((e) => e.action)).toEqual([
      'site.data_erased',
      'site.data_erased',
    ])
    const details = log.map(
      (e) => JSON.parse(String(e.detail)) as Record<string, unknown>,
    )
    expect(details[0]).toMatchObject({
      siteId: 's_a',
      scope: 'range',
      from: '2026-12-05',
      to: '2026-12-05',
      deleted: 1,
    })
    expect(details[1]).toMatchObject({
      siteId: 's_a',
      scope: 'path',
      prefix: '/account/',
      deleted: 1,
    })
    expect(JSON.stringify(log)).not.toContain('@')
  })
})

describe('delete a site', () => {
  it('needs the domain typed, then removes the site and all its events', async () => {
    await send('/one')
    await send('/two')
    expect(
      (
        await h.api('/sites/s_a', {
          method: 'DELETE',
          body: { confirm: 'nope' },
        })
      ).status,
    ).toBe(400)
    expect((await h.api('/sites/s_a', { method: 'DELETE' })).status).toBe(400)
    expect(await count()).toBe(2)
    expect(
      (
        await h.api('/sites/s_a', {
          method: 'DELETE',
          body: { confirm: 'a.example.org' },
        })
      ).status,
    ).toBe(204)
    expect(await h.storage.getSite('t_a', 's_a')).toBeNull()
    expect(
      (h.storage.dump().events ?? []).filter((e) => e.site_id === 's_a'),
    ).toHaveLength(0)
    expect((await send('/three')).status).toBe(404) // the key no longer exists
    expect((await h.api('/sites/s_a')).status).toBe(404)
    // the other tenant's site is untouched
    expect(await h.storage.getSite('t_b', 's_b')).not.toBeNull()
  })

  it('records it in the audit log', async () => {
    await send('/one')
    await h.api('/sites/s_a', {
      method: 'DELETE',
      body: { confirm: 'a.example.org' },
    })
    const log = h.storage.dump().audit_log ?? []
    expect(log.map((e) => e.action)).toEqual(['site.deleted'])
    expect(JSON.parse(String(log[0]?.detail))).toMatchObject({
      siteId: 's_a',
      events: 1,
    })
  })
})
