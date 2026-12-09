import {
  AcceptInviteInput,
  EnrollInput,
  LoginInput,
  SignUpInput,
  TotpLoginInput,
} from '@n101/schemas'
import type { AuthStepResponse, Session } from '@n101/schemas'
import { Hono } from 'hono'
import type { Context, MiddlewareHandler } from 'hono'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import type { ZodError } from 'zod'
import {
  LOGIN_CHALLENGE_TTL_MS,
  MAX_CODE_ATTEMPTS,
  PRODUCT_ISSUER,
  DEMO_SESSION_TTL_MS,
  SESSION_TTL_MS,
  SETUP_CHALLENGE_TTL_MS,
  UNFINISHED_ACCOUNT_TTL_MS,
} from './context.ts'
import type { AppDeps, Env } from './context.ts'
import { randomAlnum } from './ids.ts'
import {
  decryptSecret,
  encryptSecret,
  newRecoveryCodes,
  newToken,
} from './secrets.ts'
import type { UserRecord } from './storage.ts'
import { newTotpSecret, otpauthUri, verifyTotp } from './totp.ts'
import { sha256Hex } from './visitor-key.ts'

/** First validation message, in the words the schema gave the user. */
export function firstIssue(err: ZodError): string {
  return err.issues[0]?.message ?? 'Invalid request.'
}

const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10)

/** "ada.lovelace@x.org" -> "Ada Lovelace". */
export function nameFromEmail(email: string): string {
  const words = (email.split('@')[0] ?? '').split(/[._-]+/).filter(Boolean)
  return (
    words.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ') ||
    'New member'
  )
}

const GENERIC_LOGIN_ERROR = 'Incorrect email or password.'
const EXPIRED = 'This step expired. Please start again.'

export function createAuth(deps: AppDeps) {
  const { storage, hasher } = deps
  // `__Host-` pins the cookie to this exact host and to HTTPS; it needs Secure.
  const cookieName = deps.cookieSecure ? '__Host-n101_session' : 'n101_session'
  let dummyHash: Promise<string> | null = null

  function session(user: UserRecord, tenantName: string): Session {
    return {
      user: { id: user.id, name: user.name, email: user.email },
      tenant: { id: user.tenantId, name: tenantName },
      role: user.role,
    }
  }

  async function startSession(
    c: Context<Env>,
    user: UserRecord,
    ttlMs: number = SESSION_TTL_MS,
  ): Promise<Session> {
    const token = newToken()
    const now = deps.clock()
    await storage.createSession({
      idHash: await sha256Hex(token),
      userId: user.id,
      tenantId: user.tenantId,
      createdAt: now,
      expiresAt: now + ttlMs,
    })
    setCookie(c, cookieName, token, {
      httpOnly: true,
      secure: deps.cookieSecure,
      sameSite: 'Lax',
      path: '/',
      maxAge: ttlMs / 1000,
    })
    const tenant = await storage.getTenant(user.tenantId)
    return session(user, tenant?.name ?? '')
  }

  async function newChallenge(
    userId: string,
    kind: 'login' | 'setup',
  ): Promise<string> {
    const token = newToken()
    await storage.createChallenge({
      idHash: await sha256Hex(token),
      userId,
      kind,
      expiresAt:
        deps.clock() +
        (kind === 'login' ? LOGIN_CHALLENGE_TTL_MS : SETUP_CHALLENGE_TTL_MS),
      attempts: 0,
    })
    return token
  }

  async function setupResponse(
    user: UserRecord,
    challenge: string,
  ): Promise<AuthStepResponse> {
    const secret = await decryptSecret(deps.secretKey, user.totpSecretEnc ?? '')
    return {
      step: 'totp-setup',
      challenge,
      secret,
      otpauthUri: otpauthUri(PRODUCT_ISSUER, user.email, secret),
    }
  }

  /** An account that never finished two-factor setup is replaced, not blocked. */
  async function discardUnfinished(user: UserRecord) {
    await storage.deleteUser(user.id)
    await storage.deleteTenantIfEmpty(user.tenantId)
  }

  /** Count an attempt against a hashed key; true when it is over the limit. */
  async function throttled(kind: string, value: string): Promise<boolean> {
    const key = await sha256Hex(`${kind}:${value}`)
    return (await deps.authLimiter.hit(key, deps.clock())) === 'reject'
  }

  function addressOf(c: Context<Env>): string {
    if (deps.trustProxy) {
      const cf = c.req.header('cf-connecting-ip')
      if (cf) return cf.trim()
      const xff = c.req.header('x-forwarded-for')?.split(',')[0]?.trim()
      if (xff) return xff
    }
    return c.env.incoming?.socket?.remoteAddress ?? ''
  }

  /** Signed-in user and tenant on the context, or 401. */
  const requireSession: MiddlewareHandler<Env> = async (c, next) => {
    const token = getCookie(c, cookieName)
    const record = token
      ? await storage.sessionByHash(await sha256Hex(token), deps.clock())
      : null
    const user = record ? await storage.userById(record.userId) : null
    const tenant = user ? await storage.getTenant(user.tenantId) : null
    if (!user?.totpEnabled || !tenant)
      return c.json({ error: 'Unauthorized.' }, 401)
    c.set('user', user)
    c.set('tenant', tenant)
    return next()
  }

  const requireOwner: MiddlewareHandler<Env> = async (c, next) =>
    c.get('user').role === 'owner'
      ? next()
      : c.json({ error: 'Only owners can do this.' }, 403)

  const routes = new Hono<Env>()

  routes.post('/signup', async (c) => {
    const input = SignUpInput.safeParse(await c.req.json().catch(() => null))
    if (!input.success) return c.json({ error: firstIssue(input.error) }, 400)
    if (await throttled('signup-ip', addressOf(c)))
      return c.json({ error: 'Too many attempts. Try again later.' }, 429)
    const now = deps.clock()
    await storage.deleteUnfinishedUsers(now - UNFINISHED_ACCOUNT_TTL_MS)

    const existing = await storage.userByEmail(input.data.email)
    if (existing?.totpEnabled)
      return c.json(
        { error: 'An account with this email already exists.' },
        409,
      )
    if (existing) await discardUnfinished(existing)

    const tenantId = `t_${randomAlnum(10)}`
    await storage.createTenant({
      id: tenantId,
      name: input.data.org,
      createdAt: isoDay(now),
    })
    const secret = newTotpSecret()
    const user: UserRecord = {
      id: `u_${randomAlnum(10)}`,
      tenantId,
      name: input.data.name ?? nameFromEmail(input.data.email),
      email: input.data.email,
      passwordHash: await hasher.hash(input.data.password),
      role: 'owner',
      totpSecretEnc: await encryptSecret(deps.secretKey, secret),
      totpEnabled: false,
      totpLastStep: null,
      createdAt: now,
    }
    await storage.createUser(user)
    return c.json(
      await setupResponse(user, await newChallenge(user.id, 'setup')),
    )
  })

  routes.post('/login', async (c) => {
    const input = LoginInput.safeParse(await c.req.json().catch(() => null))
    if (!input.success) return c.json({ error: GENERIC_LOGIN_ERROR }, 400)
    if (
      (await throttled('login-email', input.data.email)) ||
      (await throttled('login-ip', addressOf(c)))
    )
      return c.json({ error: 'Too many attempts. Try again later.' }, 429)

    const user = await storage.userByEmail(input.data.email)
    // An unknown email still costs one hash, so timing does not reveal accounts.
    dummyHash ??= hasher.hash(randomAlnum(16))
    const ok = await hasher.verify(
      input.data.password,
      user?.passwordHash ?? (await dummyHash),
    )
    if (!user || !ok) return c.json({ error: GENERIC_LOGIN_ERROR }, 401)

    if (!user.totpEnabled)
      return c.json(
        await setupResponse(user, await newChallenge(user.id, 'setup')),
      )
    const body: AuthStepResponse = {
      step: 'totp',
      challenge: await newChallenge(user.id, 'login'),
    }
    return c.json(body)
  })

  /** Looks up a challenge of the given kind and spends an attempt when it fails. */
  async function useChallenge(token: string, kind: 'login' | 'setup') {
    const idHash = await sha256Hex(token)
    const ch = await storage.challengeByHash(idHash, deps.clock())
    if (!ch || ch.kind !== kind) return null
    if (ch.attempts >= MAX_CODE_ATTEMPTS) {
      await storage.deleteChallenge(idHash)
      return null
    }
    const user = await storage.userById(ch.userId)
    return user ? { idHash, user } : null
  }

  routes.post('/totp', async (c) => {
    const input = TotpLoginInput.safeParse(await c.req.json().catch(() => null))
    if (!input.success) return c.json({ error: firstIssue(input.error) }, 400)
    const found = await useChallenge(input.data.challenge, 'login')
    if (!found) return c.json({ error: EXPIRED }, 401)
    const { idHash, user } = found

    let accepted = false
    if (input.data.code !== undefined && user.totpSecretEnc) {
      const step = await verifyTotp(
        await decryptSecret(deps.secretKey, user.totpSecretEnc),
        input.data.code,
        deps.clock(),
        user.totpLastStep,
      )
      if (step !== null) {
        await storage.setTotpLastStep(user.id, step)
        accepted = true
      }
    } else if (input.data.recoveryCode !== undefined) {
      accepted = await storage.consumeRecoveryCode(
        user.id,
        await sha256Hex(input.data.recoveryCode),
      )
    }
    if (!accepted) {
      await storage.bumpChallenge(idHash)
      return c.json({ error: 'That code is not right.' }, 401)
    }
    await storage.deleteChallenge(idHash)
    return c.json(await startSession(c, user))
  })

  routes.post('/totp/enroll', async (c) => {
    const input = EnrollInput.safeParse(await c.req.json().catch(() => null))
    if (!input.success) return c.json({ error: firstIssue(input.error) }, 400)
    const found = await useChallenge(input.data.challenge, 'setup')
    if (!found || !found.user.totpSecretEnc)
      return c.json({ error: EXPIRED }, 401)
    const { idHash, user } = found

    const step = await verifyTotp(
      await decryptSecret(deps.secretKey, user.totpSecretEnc ?? ''),
      input.data.code,
      deps.clock(),
      null,
    )
    if (step === null) {
      await storage.bumpChallenge(idHash)
      return c.json({ error: 'That code is not right.' }, 401)
    }
    await storage.enableTotp(user.id, step)
    const codes = newRecoveryCodes()
    await storage.replaceRecoveryCodes(
      user.id,
      await Promise.all(codes.map((code) => sha256Hex(code))),
    )
    // Finishing setup completes an invite, if this account came from one.
    const invite = await storage.inviteByEmail(user.tenantId, user.email)
    if (invite) await storage.deleteInvite(invite.id)
    await storage.deleteChallenge(idHash)
    return c.json({
      session: await startSession(c, { ...user, totpEnabled: true }),
      recoveryCodes: codes,
    })
  })

  routes.get('/invite/:token', async (c) => {
    const invite = await storage.inviteByTokenHash(
      await sha256Hex(c.req.param('token')),
      deps.clock(),
    )
    const tenant = invite ? await storage.getTenant(invite.tenantId) : null
    if (!invite || !tenant)
      return c.json({ error: 'This invite is no longer valid.' }, 404)
    return c.json({ email: invite.email, org: tenant.name, role: invite.role })
  })

  routes.post('/invite/accept', async (c) => {
    const input = AcceptInviteInput.safeParse(
      await c.req.json().catch(() => null),
    )
    if (!input.success) return c.json({ error: firstIssue(input.error) }, 400)
    if (await throttled('invite-ip', addressOf(c)))
      return c.json({ error: 'Too many attempts. Try again later.' }, 429)
    const now = deps.clock()
    const invite = await storage.inviteByTokenHash(
      await sha256Hex(input.data.token),
      now,
    )
    if (!invite)
      return c.json({ error: 'This invite is no longer valid.' }, 404)

    const existing = await storage.userByEmail(invite.email)
    if (existing?.totpEnabled)
      return c.json(
        { error: 'An account with this email already exists.' },
        409,
      )
    if (existing) await discardUnfinished(existing)

    const secret = newTotpSecret()
    const user: UserRecord = {
      id: `u_${randomAlnum(10)}`,
      tenantId: invite.tenantId,
      name: input.data.name,
      email: invite.email,
      passwordHash: await hasher.hash(input.data.password),
      role: invite.role,
      totpSecretEnc: await encryptSecret(deps.secretKey, secret),
      totpEnabled: false,
      totpLastStep: null,
      createdAt: now,
    }
    await storage.createUser(user)
    return c.json(
      await setupResponse(user, await newChallenge(user.id, 'setup')),
    )
  })

  /**
   * The "Try the demo" button. Off unless DEMO_LOGIN is set. It signs in as one
   * fixed account without a password or a code, so that account must be a
   * read-only member: this refuses to do it for anyone who could change things.
   */
  routes.post('/demo', async (c) => {
    if (deps.demoEmail === null) return c.notFound()
    if (await throttled('demo-ip', addressOf(c)))
      return c.json({ error: 'Too many attempts. Try again later.' }, 429)
    const user = await storage.userByEmail(deps.demoEmail)
    if (!user?.totpEnabled)
      return c.json(
        {
          error:
            'The demo account is not set up. Run `pnpm seed` on the server.',
        },
        503,
      )
    if (user.role !== 'member')
      return c.json(
        { error: 'The demo account must be a read-only member.' },
        403,
      )
    return c.json(await startSession(c, user, DEMO_SESSION_TTL_MS))
  })

  routes.get('/me', requireSession, async (c) =>
    c.json(session(c.get('user'), c.get('tenant').name)),
  )

  routes.post('/logout', async (c) => {
    const token = getCookie(c, cookieName)
    if (token) await storage.deleteSession(await sha256Hex(token))
    deleteCookie(c, cookieName, { path: '/', secure: deps.cookieSecure })
    return c.body(null, 204)
  })

  function clearSessionCookie(c: Context<Env>) {
    deleteCookie(c, cookieName, { path: '/', secure: deps.cookieSecure })
  }

  return { routes, requireSession, requireOwner, clearSessionCookie }
}
