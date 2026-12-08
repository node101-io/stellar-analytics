import { ChangeRoleInput, DeleteConfirm, InviteInput } from '@n101/schemas'
import type { InviteResult, Member } from '@n101/schemas'
import { Hono } from 'hono'
import type { createAuth } from './auth-routes.ts'
import { firstIssue, nameFromEmail } from './auth-routes.ts'
import { INVITE_TTL_MS } from './context.ts'
import type { AppDeps, Env } from './context.ts'
import { randomAlnum } from './ids.ts'
import { newToken } from './secrets.ts'
import type { InviteRecord, UserRecord } from './storage.ts'
import { sha256Hex } from './visitor-key.ts'

const activeMember = (u: UserRecord): Member => ({
  id: u.id,
  name: u.name,
  email: u.email,
  role: u.role,
  status: 'active',
})

const invitedMember = (i: InviteRecord): Member => ({
  id: i.id,
  name: nameFromEmail(i.email),
  email: i.email,
  role: i.role,
  status: 'invited',
})

/**
 * Team and organization management. Everything is scoped to the caller's own
 * tenant, and everything that changes something needs an owner. Invites carry
 * a one-time link instead of an email (there is no mail service): the owner
 * copies it and sends it.
 */
export function createTeamRoutes(
  deps: AppDeps,
  auth: ReturnType<typeof createAuth>,
) {
  const { storage } = deps
  const { requireOwner } = auth
  const routes = new Hono<Env>()

  async function issueLink(invite: InviteRecord): Promise<InviteResult> {
    const token = newToken()
    const expiresAt = deps.clock() + INVITE_TTL_MS
    await storage.replaceInviteToken(
      invite.id,
      await sha256Hex(token),
      expiresAt,
    )
    return {
      member: invitedMember({ ...invite, expiresAt }),
      link: `${deps.portalUrl.replace(/\/+$/, '')}/join?token=${token}`,
    }
  }

  routes.get('/tenant', async (c) => {
    const tenant = c.get('tenant')
    const [users, invites] = await Promise.all([
      storage.listUsers(tenant.id),
      storage.listInvites(tenant.id, deps.clock()),
    ])
    return c.json({
      tenant: { id: tenant.id, name: tenant.name },
      members: [...users.map(activeMember), ...invites.map(invitedMember)],
    })
  })

  routes.post('/members/invites', requireOwner, async (c) => {
    const input = InviteInput.safeParse(await c.req.json().catch(() => null))
    if (!input.success) return c.json({ error: firstIssue(input.error) }, 400)
    const tenant = c.get('tenant')
    if (await storage.userByEmail(input.data.email))
      return c.json({ error: 'That email already has an account.' }, 409)

    // Inviting someone again replaces the earlier link.
    const earlier = await storage.inviteByEmail(tenant.id, input.data.email)
    if (earlier) await storage.deleteInvite(earlier.id)
    const now = deps.clock()
    const invite: InviteRecord = {
      id: `i_${randomAlnum(10)}`,
      tenantId: tenant.id,
      email: input.data.email,
      role: input.data.role,
      tokenHash: await sha256Hex(newToken()), // replaced by issueLink
      createdAt: now,
      expiresAt: now + INVITE_TTL_MS,
    }
    await storage.createInvite(invite)
    await storage.addAudit({
      tenantId: tenant.id,
      userId: c.get('user').id,
      action: 'member.invited',
      detail: { inviteId: invite.id, role: invite.role },
      ts: now,
    })
    return c.json(await issueLink(invite), 201)
  })

  routes.post('/members/:id/resend', requireOwner, async (c) => {
    const invite = await storage.inviteById(
      c.get('tenant').id,
      c.req.param('id'),
    )
    if (!invite) return c.json({ error: 'Invite not found.' }, 404)
    return c.json(await issueLink(invite))
  })

  routes.patch('/members/:id', requireOwner, async (c) => {
    const input = ChangeRoleInput.safeParse(
      await c.req.json().catch(() => null),
    )
    if (!input.success) return c.json({ error: firstIssue(input.error) }, 400)
    const tenant = c.get('tenant')
    const target = await storage.userById(c.req.param('id'))
    if (!target || target.tenantId !== tenant.id || !target.totpEnabled)
      return c.json({ error: 'Member not found.' }, 404)
    if (target.role === input.data.role) return c.json(activeMember(target))
    if (
      target.role === 'owner' &&
      input.data.role === 'member' &&
      (await storage.countOwners(tenant.id)) <= 1
    )
      return c.json({ error: 'An organization needs at least one owner.' }, 409)
    await storage.setUserRole(target.id, input.data.role)
    await storage.addAudit({
      tenantId: tenant.id,
      userId: c.get('user').id,
      action: 'member.role_changed',
      detail: { memberId: target.id, from: target.role, to: input.data.role },
      ts: deps.clock(),
    })
    return c.json(activeMember({ ...target, role: input.data.role }))
  })

  routes.delete('/members/:id', requireOwner, async (c) => {
    const tenant = c.get('tenant')
    const me = c.get('user')
    const id = c.req.param('id')
    const invite = await storage.inviteById(tenant.id, id)
    if (invite) {
      await storage.deleteInvite(invite.id)
      return c.body(null, 204)
    }
    const target = await storage.userById(id)
    if (!target || target.tenantId !== tenant.id)
      return c.json({ error: 'Member not found.' }, 404)
    if (target.id === me.id)
      return c.json({ error: 'You cannot remove yourself.' }, 409)
    await storage.deleteUser(target.id) // also ends their sessions
    await storage.addAudit({
      tenantId: tenant.id,
      userId: me.id,
      action: 'member.removed',
      detail: { memberId: target.id },
      ts: deps.clock(),
    })
    return c.body(null, 204)
  })

  routes.delete('/tenant', requireOwner, async (c) => {
    const input = DeleteConfirm.safeParse(await c.req.json().catch(() => null))
    const tenant = c.get('tenant')
    if (!input.success || input.data.confirm !== tenant.name)
      return c.json({ error: 'Type the organization name to confirm.' }, 400)
    await storage.deleteTenant(tenant.id)
    auth.clearSessionCookie(c)
    return c.body(null, 204)
  })

  return routes
}
