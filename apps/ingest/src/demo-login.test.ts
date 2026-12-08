import { afterEach, describe, expect, it } from 'vitest'
import { harness } from './test-helpers.ts'
import type { Harness } from './test-helpers.ts'

let h: Harness
afterEach(() => h.storage.close())

const demo = (
  opts: {
    as?: null
    cookie?: string
    ip?: string
    origin?: string | null
  } = {},
) => h.api('/auth/demo', { as: null, method: 'POST', ...opts })

describe('Try the demo (off by default)', () => {
  it('does not exist unless DEMO_LOGIN is set', async () => {
    h = await harness()
    expect((await demo()).status).toBe(404)
  })
})

describe('Try the demo (on)', () => {
  it('signs in as the read-only member without a password or a code', async () => {
    h = await harness({ demoEmail: 'a-member@example.org' })
    const res = await demo()
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({
      user: { email: 'a-member@example.org' },
      tenant: { name: 'Tenant A' },
      role: 'member',
    })
    const cookie = (res.headers.get('set-cookie') ?? '').split(';')[0] ?? ''
    expect((await h.api('/sites', { as: null, cookie })).status).toBe(200)
  })

  it('the session is short (12 hours) and the cookie is HttpOnly', async () => {
    h = await harness({ demoEmail: 'a-member@example.org' })
    const res = await demo()
    const flags = res.headers.get('set-cookie') ?? ''
    expect(flags).toContain('HttpOnly')
    expect(flags).toContain('Max-Age=43200')
    const [row] = (h.storage.dump().sessions ?? []).filter(
      (s) =>
        s.user_id === 'u_a-member' &&
        Number(s.expires_at) - Number(s.created_at) === 43_200_000,
    )
    expect(row).toBeDefined()
  })

  it('the demo visitor can read but cannot change anything', async () => {
    h = await harness({ demoEmail: 'a-member@example.org' })
    const cookie =
      ((await demo()).headers.get('set-cookie') ?? '').split(';')[0] ?? ''
    const attempts: [string, string, unknown?][] = [
      ['/sites', 'POST', { domain: 'x.example.com' }],
      ['/sites/s_a/regenerate-key', 'POST'],
      ['/sites/s_a', 'DELETE', { confirm: 'a.example.org' }],
      [
        '/sites/s_a/erase',
        'POST',
        { scope: 'path', confirm: 'a.example.org', prefix: '/' },
      ],
      ['/members/invites', 'POST', { email: 'x@example.org', role: 'member' }],
      ['/members/u_a', 'PATCH', { role: 'member' }],
      ['/members/u_a', 'DELETE'],
      ['/tenant', 'DELETE', { confirm: 'Tenant A' }],
    ]
    for (const [path, method, body] of attempts) {
      const res = await h.api(path, {
        as: null,
        cookie,
        method,
        ...(body === undefined ? {} : { body }),
      })
      expect(res.status, `${method} ${path}`).toBe(403)
    }
    expect(await h.storage.getSite('t_a', 's_a')).not.toBeNull()
  })

  it('refuses to sign in as an owner, even if misconfigured', async () => {
    h = await harness({ demoEmail: 'a@example.org' })
    const res = await demo()
    expect(res.status).toBe(403)
    expect(res.headers.get('set-cookie')).toBeNull()
  })

  it('says so when the demo account was never created', async () => {
    h = await harness({ demoEmail: 'nobody@example.org' })
    const res = await demo()
    expect(res.status).toBe(503)
    expect(((await res.json()) as { error: string }).error).toContain(
      'pnpm seed',
    )
  })

  it('refuses an account that never finished setup', async () => {
    h = await harness({ demoEmail: 'half@example.org' })
    await h.storage.createUser({
      id: 'u_half',
      tenantId: 't_a',
      name: 'Half',
      email: 'half@example.org',
      passwordHash: 'x',
      role: 'member',
      totpSecretEnc: null,
      createdAt: h.clock.now,
    })
    expect((await demo()).status).toBe(503)
  })

  it('is throttled and checked for origin like every other sign-in call', async () => {
    h = await harness({ demoEmail: 'a-member@example.org' })
    expect((await demo({ origin: 'https://evil.example' })).status).toBe(403)
    const statuses: number[] = []
    for (let i = 0; i < 12; i++) statuses.push((await demo()).status)
    expect(statuses.slice(0, 10).every((s) => s === 200)).toBe(true)
    expect(statuses.slice(10)).toEqual([429, 429])
  })

  it('removing the member ends the demo sessions too', async () => {
    h = await harness({ demoEmail: 'a-member@example.org' })
    const cookie =
      ((await demo()).headers.get('set-cookie') ?? '').split(';')[0] ?? ''
    await h.api('/members/u_a-member', { method: 'DELETE' })
    expect((await h.api('/sites', { as: null, cookie })).status).toBe(401)
  })
})
