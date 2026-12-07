import type { InviteResult, Member } from '@n101/schemas'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { PASSWORD, codeNow, harness } from './test-helpers.ts'
import type { Harness } from './test-helpers.ts'

let h: Harness
beforeEach(async () => {
  h = await harness()
})
afterEach(() => h.storage.close())

const json = async <T>(res: Response) => (await res.json()) as T
const tenantMembers = async (as: 'a' | 'a-member' | 'b' = 'a') =>
  (await json<{ members: Member[] }>(await h.api('/tenant', { as }))).members
const tokenOf = (link: string) => new URL(link).searchParams.get('token') ?? ''
const invite = (
  email: string,
  role: 'owner' | 'member' = 'member',
  as: 'a' | 'a-member' = 'a',
) => h.api('/members/invites', { method: 'POST', as, body: { email, role } })

const anon = (path: string, body?: unknown, method = 'POST') =>
  h.api(path, { as: null, method, ...(body === undefined ? {} : { body }) })

describe('invites', () => {
  it('an owner gets a one-time link and the invitee shows as invited', async () => {
    const res = await invite('Grace@Example.org', 'member')
    expect(res.status).toBe(201)
    const { member, link } = await json<InviteResult>(res)
    expect(member).toMatchObject({
      email: 'grace@example.org',
      role: 'member',
      status: 'invited',
    })
    expect(link.startsWith('http://localhost:3000/join?token=')).toBe(true)
    expect(
      (await tenantMembers())
        .filter((m) => m.status === 'invited')
        .map((m) => m.email),
    ).toEqual(['grace@example.org'])
  })

  it('keeps only a hash of the link token', async () => {
    const { link } = await json<InviteResult>(await invite('grace@example.org'))
    expect(JSON.stringify(h.storage.dump())).not.toContain(tokenOf(link))
  })

  it('only owners can invite, and only to a new email', async () => {
    expect((await invite('x@example.org', 'member', 'a-member')).status).toBe(
      403,
    )
    expect((await invite('b@example.org')).status).toBe(409) // already has an account (tenant B)
    expect(
      (
        await h.api('/members/invites', {
          method: 'POST',
          body: { email: 'bad', role: 'member' },
        })
      ).status,
    ).toBe(400)
    expect(
      (
        await h.api('/members/invites', {
          method: 'POST',
          body: { email: 'x@example.org', role: 'root' },
        })
      ).status,
    ).toBe(400)
  })

  it('a preview tells the page who is invited, without exposing anything else', async () => {
    const { link } = await json<InviteResult>(
      await invite('grace@example.org', 'owner'),
    )
    const res = await anon(`/auth/invite/${tokenOf(link)}`, undefined, 'GET')
    expect(await json(res)).toEqual({
      email: 'grace@example.org',
      org: 'Tenant A',
      role: 'owner',
    })
    expect((await anon('/auth/invite/nonsense', undefined, 'GET')).status).toBe(
      404,
    )
  })

  it('accepting sets up a password and two-factor, then joins the team with the invited role', async () => {
    const { link } = await json<InviteResult>(
      await invite('grace@example.org', 'member'),
    )
    const accept = await anon('/auth/invite/accept', {
      token: tokenOf(link),
      name: 'Grace Hopper',
      password: PASSWORD,
    })
    expect(accept.status).toBe(200)
    const setup = await json<{ challenge: string; secret: string }>(accept)
    // not a member yet: still listed as invited
    expect(
      (await tenantMembers()).find((m) => m.email === 'grace@example.org')
        ?.status,
    ).toBe('invited')
    const enroll = await anon('/auth/totp/enroll', {
      challenge: setup.challenge,
      code: await codeNow(setup.secret, h.clock.now),
    })
    expect(enroll.status).toBe(200)
    const cookie = (enroll.headers.get('set-cookie') ?? '').split(';')[0] ?? ''
    const me = await json<{
      role: string
      tenant: { name: string }
      user: { name: string }
    }>(await h.api('/auth/me', { as: null, cookie }))
    expect(me).toMatchObject({
      role: 'member',
      tenant: { name: 'Tenant A' },
      user: { name: 'Grace Hopper' },
    })
    const grace = (await tenantMembers()).filter(
      (m) => m.email === 'grace@example.org',
    )
    expect(grace).toEqual([
      expect.objectContaining({ status: 'active', role: 'member' }),
    ])
    // the link is spent
    expect(
      (await anon(`/auth/invite/${tokenOf(link)}`, undefined, 'GET')).status,
    ).toBe(404)
  })

  it('a new member sees tenant A only, and cannot change anything', async () => {
    const { link } = await json<InviteResult>(await invite('grace@example.org'))
    const setup = await json<{ challenge: string; secret: string }>(
      await anon('/auth/invite/accept', {
        token: tokenOf(link),
        name: 'Grace',
        password: PASSWORD,
      }),
    )
    const enroll = await anon('/auth/totp/enroll', {
      challenge: setup.challenge,
      code: await codeNow(setup.secret, h.clock.now),
    })
    const cookie = (enroll.headers.get('set-cookie') ?? '').split(';')[0] ?? ''
    expect(
      (
        await json<{ id: string }[]>(
          await h.api('/sites', { as: null, cookie }),
        )
      ).map((s) => s.id),
    ).toEqual(['s_a'])
    const add = await h.api('/sites', {
      as: null,
      cookie,
      method: 'POST',
      body: { domain: 'x.example.com' },
    })
    expect(add.status).toBe(403)
  })

  it('inviting the same email again replaces the earlier link', async () => {
    const first = await json<InviteResult>(await invite('grace@example.org'))
    const second = await json<InviteResult>(
      await invite('grace@example.org', 'owner'),
    )
    expect(tokenOf(first.link)).not.toBe(tokenOf(second.link))
    expect(
      (await anon(`/auth/invite/${tokenOf(first.link)}`, undefined, 'GET'))
        .status,
    ).toBe(404)
    expect(
      (await anon(`/auth/invite/${tokenOf(second.link)}`, undefined, 'GET'))
        .status,
    ).toBe(200)
    expect(
      (await tenantMembers()).filter((m) => m.email === 'grace@example.org'),
    ).toHaveLength(1)
  })

  it('resend gives a fresh link and retires the old one; cancel retires them all', async () => {
    const first = await json<InviteResult>(await invite('grace@example.org'))
    const again = await json<InviteResult>(
      await h.api(`/members/${first.member.id}/resend`, { method: 'POST' }),
    )
    expect(tokenOf(again.link)).not.toBe(tokenOf(first.link))
    expect(
      (await anon(`/auth/invite/${tokenOf(first.link)}`, undefined, 'GET'))
        .status,
    ).toBe(404)
    expect(
      (await h.api(`/members/${first.member.id}`, { method: 'DELETE' })).status,
    ).toBe(204)
    expect(
      (await anon(`/auth/invite/${tokenOf(again.link)}`, undefined, 'GET'))
        .status,
    ).toBe(404)
    expect(
      (await tenantMembers()).some((m) => m.email === 'grace@example.org'),
    ).toBe(false)
  })

  it('another tenant cannot resend or cancel our invite', async () => {
    const { member } = await json<InviteResult>(
      await invite('grace@example.org'),
    )
    expect(
      (await h.api(`/members/${member.id}/resend`, { method: 'POST', as: 'b' }))
        .status,
    ).toBe(404)
    expect(
      (await h.api(`/members/${member.id}`, { method: 'DELETE', as: 'b' }))
        .status,
    ).toBe(404)
  })

  it('a link expires after seven days', async () => {
    const { link } = await json<InviteResult>(await invite('grace@example.org'))
    h.clock.now += 8 * 86_400_000
    expect(
      (await anon(`/auth/invite/${tokenOf(link)}`, undefined, 'GET')).status,
    ).toBe(404)
    const accept = await anon('/auth/invite/accept', {
      token: tokenOf(link),
      name: 'G',
      password: PASSWORD,
    })
    expect(accept.status).toBe(404)
    expect(
      (await tenantMembers()).some((m) => m.email === 'grace@example.org'),
    ).toBe(false)
  })

  it('checks the name and password when accepting', async () => {
    const { link } = await json<InviteResult>(await invite('grace@example.org'))
    expect(
      (
        await anon('/auth/invite/accept', {
          token: tokenOf(link),
          name: '',
          password: PASSWORD,
        })
      ).status,
    ).toBe(400)
    expect(
      (
        await anon('/auth/invite/accept', {
          token: tokenOf(link),
          name: 'G',
          password: 'short',
        })
      ).status,
    ).toBe(400)
  })
})

describe('members', () => {
  it('lists active members and pending invites', async () => {
    await invite('grace@example.org')
    const members = await tenantMembers()
    expect(members.map((m) => `${m.email}:${m.status}`).sort()).toEqual([
      'a-member@example.org:active',
      'a@example.org:active',
      'grace@example.org:invited',
    ])
  })

  it('an owner can make a member an owner, and the change applies at once', async () => {
    const res = await h.api('/members/u_a-member', {
      method: 'PATCH',
      body: { role: 'owner' },
    })
    expect(res.status).toBe(200)
    const me = await json<{ role: string }>(
      await h.api('/auth/me', { as: 'a-member' }),
    )
    expect(me.role).toBe('owner')
    expect(
      (
        await h.api('/sites', {
          as: 'a-member',
          method: 'POST',
          body: { domain: 'x.example.com' },
        })
      ).status,
    ).toBe(201)
  })

  it('an organization always keeps at least one owner', async () => {
    const res = await h.api('/members/u_a', {
      method: 'PATCH',
      body: { role: 'member' },
    })
    expect(res.status).toBe(409)
    expect((await h.storage.userById('u_a'))?.role).toBe('owner')
    await h.api('/members/u_a-member', {
      method: 'PATCH',
      body: { role: 'owner' },
    })
    expect(
      (
        await h.api('/members/u_a', {
          method: 'PATCH',
          body: { role: 'member' },
        })
      ).status,
    ).toBe(200)
  })

  it('a member cannot change roles or remove anyone', async () => {
    expect(
      (
        await h.api('/members/u_a', {
          method: 'PATCH',
          as: 'a-member',
          body: { role: 'member' },
        })
      ).status,
    ).toBe(403)
    expect(
      (await h.api('/members/u_a', { method: 'DELETE', as: 'a-member' }))
        .status,
    ).toBe(403)
    expect((await h.storage.userById('u_a'))?.role).toBe('owner')
  })

  it('removing a member ends their access at once', async () => {
    expect((await h.api('/sites', { as: 'a-member' })).status).toBe(200)
    expect(
      (await h.api('/members/u_a-member', { method: 'DELETE' })).status,
    ).toBe(204)
    expect((await h.api('/sites', { as: 'a-member' })).status).toBe(401)
    expect((await tenantMembers()).map((m) => m.email)).toEqual([
      'a@example.org',
    ])
  })

  it('you cannot remove yourself', async () => {
    expect((await h.api('/members/u_a', { method: 'DELETE' })).status).toBe(409)
  })

  it('rejects a bad role and an unknown member', async () => {
    expect(
      (
        await h.api('/members/u_a-member', {
          method: 'PATCH',
          body: { role: 'admin' },
        })
      ).status,
    ).toBe(400)
    expect(
      (
        await h.api('/members/u_nobody', {
          method: 'PATCH',
          body: { role: 'member' },
        })
      ).status,
    ).toBe(404)
    expect(
      (await h.api('/members/u_nobody', { method: 'DELETE' })).status,
    ).toBe(404)
  })

  it('records who did what, without email addresses', async () => {
    await invite('grace@example.org')
    await h.api('/members/u_a-member', {
      method: 'PATCH',
      body: { role: 'owner' },
    })
    await h.api('/members/u_a-member', { method: 'DELETE' })
    const log = h.storage.dump().audit_log ?? []
    expect(log.map((e) => e.action)).toEqual([
      'member.invited',
      'member.role_changed',
      'member.removed',
    ])
    expect(JSON.stringify(log)).not.toContain('@')
    expect(log.every((e) => e.user_id === 'u_a')).toBe(true)
  })
})

describe('delete organization', () => {
  it('needs the exact name, then removes everything of the tenant and nothing else', async () => {
    await h.send({ site: h.sites.a?.key, type: 'pageview', url: '/' })
    await h.send(
      { site: h.sites.b?.key, type: 'pageview', url: '/' },
      { origin: 'https://b.example.org' },
    )
    expect(
      (await h.api('/tenant', { method: 'DELETE', body: { confirm: 'wrong' } }))
        .status,
    ).toBe(400)
    expect(
      (await h.api('/tenant', { method: 'DELETE', body: {} })).status,
    ).toBe(400)
    expect(
      (
        await h.api('/tenant', {
          method: 'DELETE',
          body: { confirm: 'Tenant A' },
        })
      ).status,
    ).toBe(204)

    const dump = h.storage.dump()
    expect((dump.tenants ?? []).map((t) => t.id)).toEqual(['t_b'])
    expect((dump.users ?? []).map((u) => u.id)).toEqual(['u_b'])
    expect((dump.sites ?? []).map((s) => s.id)).toEqual(['s_b'])
    expect((dump.events ?? []).every((e) => e.site_id === 's_b')).toBe(true)
    expect((dump.events ?? []).length).toBe(1)
    expect((await h.api('/sites', { as: 'a' })).status).toBe(401)
    expect((await h.api('/sites', { as: 'a-member' })).status).toBe(401)
    expect((await h.api('/sites', { as: 'b' })).status).toBe(200)
  })

  it('only an owner can do it', async () => {
    expect(
      (
        await h.api('/tenant', {
          method: 'DELETE',
          as: 'a-member',
          body: { confirm: 'Tenant A' },
        })
      ).status,
    ).toBe(403)
    expect(await h.storage.getTenant('t_a')).not.toBeNull()
  })
})
