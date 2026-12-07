import type { AuthStepResponse } from '@n101/schemas'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { PASSWORD, TOTP_SECRET, codeNow, harness } from './test-helpers.ts'
import type { Harness } from './test-helpers.ts'

let h: Harness
beforeEach(async () => {
  h = await harness()
})
afterEach(() => h.storage.close())

const post = (
  path: string,
  body: unknown,
  opts: { cookie?: string; origin?: string | null; ip?: string } = {},
) => h.api(path, { as: null, method: 'POST', body, ...opts })

const jsonOf = async <T>(res: Response) => (await res.json()) as T

/** The session cookie a response sets, as "name=value", or null. */
function cookieOf(res: Response): string | null {
  const raw = res.headers.get('set-cookie')
  return raw ? (raw.split(';')[0] ?? null) : null
}

interface Setup {
  step: 'totp-setup'
  challenge: string
  secret: string
  otpauthUri: string
}

async function signUp(email = 'ada@example.org', org = 'Aquila Finance') {
  const res = await post('/auth/signup', { org, email, password: PASSWORD })
  return { res, body: res.ok ? await jsonOf<Setup>(res) : null }
}

/** Sign up and finish two-factor setup. Returns the session cookie and the recovery codes. */
async function createAccount(
  email = 'ada@example.org',
  org = 'Aquila Finance',
) {
  const { body } = await signUp(email, org)
  if (!body) throw new Error('signup failed')
  const res = await post('/auth/totp/enroll', {
    challenge: body.challenge,
    code: await codeNow(body.secret, h.clock.now),
  })
  const result = await jsonOf<{
    session: { user: { email: string } }
    recoveryCodes: string[]
  }>(res)
  return { res, body, cookie: cookieOf(res) ?? '', ...result }
}

describe('sign up', () => {
  it('creates the account but does not sign in until the first code is verified', async () => {
    const { res, body } = await signUp()
    expect(res.status).toBe(200)
    expect(body?.step).toBe('totp-setup')
    expect(body?.secret).toMatch(/^[A-Z2-7]{32}$/)
    expect(body?.otpauthUri).toContain('otpauth://totp/')
    expect(body?.otpauthUri).toContain(`secret=${body?.secret}`)
    expect(cookieOf(res)).toBeNull()
    expect((await h.api('/auth/me', { as: null })).status).toBe(401)
  })

  it('finishes with a session cookie, a session and eight recovery codes', async () => {
    const acct = await createAccount()
    expect(acct.res.status).toBe(200)
    expect(acct.recoveryCodes).toHaveLength(8)
    const flags = acct.res.headers.get('set-cookie') ?? ''
    expect(flags).toContain('HttpOnly')
    expect(flags).toContain('SameSite=Lax')
    expect(flags).toContain('Path=/')
    expect(flags).not.toContain('Secure') // local development over http
    const me = await h.api('/auth/me', { as: null, cookie: acct.cookie })
    expect(await jsonOf(me)).toMatchObject({
      user: { email: 'ada@example.org', name: 'Ada' },
      tenant: { name: 'Aquila Finance' },
      role: 'owner',
    })
  })

  it('stores a password hash, an encrypted secret and hashed recovery codes only', async () => {
    const acct = await createAccount()
    const dump = JSON.stringify(h.storage.dump())
    expect(dump).not.toContain(PASSWORD)
    expect(dump).not.toContain(acct.body.secret)
    for (const code of acct.recoveryCodes) expect(dump).not.toContain(code)
    const user = await h.storage.userByEmail('ada@example.org')
    expect(user?.passwordHash.startsWith('scrypt$')).toBe(true)
    expect(user?.totpEnabled).toBe(true)
    // session cookie token is not stored either, only its hash
    expect(dump).not.toContain(acct.cookie.split('=')[1] ?? 'x')
  })

  it('checks the input and normalizes the email', async () => {
    expect(
      (
        await post('/auth/signup', {
          org: 'X',
          email: 'nope',
          password: PASSWORD,
        })
      ).status,
    ).toBe(400)
    const short = await post('/auth/signup', {
      org: 'X',
      email: 'a@b.co',
      password: 'short',
    })
    expect(short.status).toBe(400)
    expect((await jsonOf<{ error: string }>(short)).error).toBe(
      'Use at least 12 characters.',
    )
    expect(
      (
        await post('/auth/signup', {
          org: '',
          email: 'a@b.co',
          password: PASSWORD,
        })
      ).status,
    ).toBe(400)
    expect((await post('/auth/signup', 'not json')).status).toBe(400)
    await signUp('  Ada@Example.ORG ')
    expect(await h.storage.userByEmail('ada@example.org')).not.toBeNull()
  })

  it('refuses an email that already has a finished account', async () => {
    await createAccount()
    const again = await signUp()
    expect(again.res.status).toBe(409)
  })

  it('replaces an unfinished sign-up with the same email instead of blocking it', async () => {
    await signUp('ada@example.org', 'First try')
    const second = await signUp('ada@example.org', 'Second try')
    expect(second.res.status).toBe(200)
    const tenants = (h.storage.dump().tenants ?? []).map((t) => t.name)
    expect(tenants).not.toContain('First try')
    expect(tenants).toContain('Second try')
  })

  it('cleans up sign-ups that were abandoned for over an hour', async () => {
    await signUp('old@example.org', 'Abandoned')
    h.clock.now += 61 * 60_000
    await signUp('new@example.org', 'Fresh')
    expect(await h.storage.userByEmail('old@example.org')).toBeNull()
    expect((h.storage.dump().tenants ?? []).map((t) => t.name)).not.toContain(
      'Abandoned',
    )
  })

  it('does not accept a wrong first code, and gives up after five tries', async () => {
    const { body } = await signUp()
    for (let i = 0; i < 5; i++) {
      const res = await post('/auth/totp/enroll', {
        challenge: body?.challenge,
        code: '000000',
      })
      expect(res.status).toBe(401)
    }
    const right = await post('/auth/totp/enroll', {
      challenge: body?.challenge,
      code: await codeNow(body?.secret ?? '', h.clock.now),
    })
    expect(right.status).toBe(401) // the challenge is spent: start again
  })

  it('a setup challenge cannot be used to log in, nor a login challenge to enroll', async () => {
    const { body } = await signUp()
    const asLogin = await post('/auth/totp', {
      challenge: body?.challenge,
      code: await codeNow(body?.secret ?? '', h.clock.now),
    })
    expect(asLogin.status).toBe(401)
    await createAccount('bob@example.org')
    const login = await jsonOf<{ challenge: string }>(
      await post('/auth/login', {
        email: 'bob@example.org',
        password: PASSWORD,
      }),
    )
    const asEnroll = await post('/auth/totp/enroll', {
      challenge: login.challenge,
      code: '123456',
    })
    expect(asEnroll.status).toBe(401)
  })

  it('a setup challenge expires after half an hour', async () => {
    const { body } = await signUp()
    h.clock.now += 31 * 60_000
    const res = await post('/auth/totp/enroll', {
      challenge: body?.challenge,
      code: await codeNow(body?.secret ?? '', h.clock.now),
    })
    expect(res.status).toBe(401)
  })
})

describe('log in', () => {
  async function login(email = 'ada@example.org', password = PASSWORD) {
    const res = await post('/auth/login', { email, password })
    return { res, body: res.ok ? await jsonOf<AuthStepResponse>(res) : null }
  }

  it('password first, then a code, then a session', async () => {
    const acct = await createAccount()
    h.clock.now += 60_000 // a later time step than the one setup used
    const { res, body } = await login()
    expect(res.status).toBe(200)
    expect(body?.step).toBe('totp')
    expect(cookieOf(res)).toBeNull()
    const done = await post('/auth/totp', {
      challenge: body?.challenge,
      code: await codeNow(acct.body.secret, h.clock.now),
    })
    expect(done.status).toBe(200)
    const cookie = cookieOf(done) ?? ''
    expect((await h.api('/sites', { as: null, cookie })).status).toBe(200)
  })

  it('gives the same answer for a wrong password and an unknown email', async () => {
    await createAccount()
    const wrong = await login('ada@example.org', 'wrong password here')
    const unknown = await login('nobody@example.org')
    expect(wrong.res.status).toBe(401)
    expect(unknown.res.status).toBe(401)
    expect(await wrong.res.text()).toBe(await unknown.res.text())
  })

  it('refuses a code that was already used', async () => {
    const acct = await createAccount()
    h.clock.now += 60_000
    const code = await codeNow(acct.body.secret, h.clock.now)
    const first = await login()
    expect(
      (await post('/auth/totp', { challenge: first.body?.challenge, code }))
        .status,
    ).toBe(200)
    const second = await login()
    expect(
      (await post('/auth/totp', { challenge: second.body?.challenge, code }))
        .status,
    ).toBe(401)
  })

  it('refuses a wrong code, and a challenge dies after five wrong tries', async () => {
    const acct = await createAccount()
    h.clock.now += 60_000
    const { body } = await login()
    for (let i = 0; i < 5; i++)
      expect(
        (
          await post('/auth/totp', {
            challenge: body?.challenge,
            code: '000000',
          })
        ).status,
      ).toBe(401)
    const right = await post('/auth/totp', {
      challenge: body?.challenge,
      code: await codeNow(acct.body.secret, h.clock.now),
    })
    expect(right.status).toBe(401)
  })

  it('a login challenge expires after ten minutes', async () => {
    const acct = await createAccount()
    h.clock.now += 60_000
    const { body } = await login()
    h.clock.now += 11 * 60_000
    const res = await post('/auth/totp', {
      challenge: body?.challenge,
      code: await codeNow(acct.body.secret, h.clock.now),
    })
    expect(res.status).toBe(401)
  })

  it('accepts each recovery code once', async () => {
    const acct = await createAccount()
    const code = acct.recoveryCodes[0] ?? ''
    const first = await login()
    const ok = await post('/auth/totp', {
      challenge: first.body?.challenge,
      recoveryCode: code.toUpperCase(),
    })
    expect(ok.status).toBe(200)
    const second = await login()
    const again = await post('/auth/totp', {
      challenge: second.body?.challenge,
      recoveryCode: code,
    })
    expect(again.status).toBe(401)
    // another code still works
    const third = await login()
    const other = await post('/auth/totp', {
      challenge: third.body?.challenge,
      recoveryCode: acct.recoveryCodes[1],
    })
    expect(other.status).toBe(200)
  })

  it('needs exactly one of code or recovery code', async () => {
    await createAccount()
    const { body } = await login()
    expect(
      (await post('/auth/totp', { challenge: body?.challenge })).status,
    ).toBe(400)
    expect(
      (
        await post('/auth/totp', {
          challenge: body?.challenge,
          code: '123456',
          recoveryCode: 'abcde-fghij',
        })
      ).status,
    ).toBe(400)
  })

  it('sends someone who never finished setup back to it, with the same secret', async () => {
    const { body } = await signUp()
    const { res, body: again } = await login()
    expect(res.status).toBe(200)
    expect(again?.step).toBe('totp-setup')
    expect((again as Setup | null)?.secret).toBe(body?.secret)
  })

  it('logging out ends the session on the server too', async () => {
    const acct = await createAccount()
    expect(
      (await h.api('/sites', { as: null, cookie: acct.cookie })).status,
    ).toBe(200)
    const out = await h.api('/auth/logout', {
      as: null,
      method: 'POST',
      cookie: acct.cookie,
    })
    expect(out.status).toBe(204)
    expect(out.headers.get('set-cookie') ?? '').toMatch(
      /n101_session=;|Max-Age=0|Expires=/,
    )
    expect(
      (await h.api('/sites', { as: null, cookie: acct.cookie })).status,
    ).toBe(401)
    expect(
      h.storage
        .dump()
        .sessions?.some((s) => s.user_id === acct.session.user.email),
    ).toBe(false)
  })

  it('slows down guessing: too many attempts for one email gets a 429', async () => {
    await createAccount()
    const statuses: number[] = []
    for (let i = 0; i < 12; i++)
      statuses.push(
        (await login('ada@example.org', 'wrong password here')).res.status,
      )
    expect(statuses.slice(0, 10).every((s) => s === 401)).toBe(true)
    expect(statuses.slice(10)).toEqual([429, 429])
    // the right password is refused too while the limit holds
    expect((await login()).res.status).toBe(429)
  })

  it('the limit also covers one address trying many emails', async () => {
    const statuses: number[] = []
    for (let i = 0; i < 12; i++)
      statuses.push(
        (await login(`user${i}@example.org`, 'wrong password here')).res.status,
      )
    expect(statuses.slice(10)).toEqual([429, 429])
  })
})

describe('cookie in production', () => {
  it('uses the __Host- prefix and the Secure flag', async () => {
    const secure = await harness()
    secure.deps.cookieSecure = true
    const app = (await import('./app.ts')).createApp(secure.deps)
    const env = { incoming: { socket: { remoteAddress: '203.0.113.5' } } }
    const headers = {
      'content-type': 'application/json',
      origin: 'http://localhost:3000',
    }
    const res = await app.request(
      '/api/auth/signup',
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          org: 'X',
          email: 'z@example.org',
          password: PASSWORD,
        }),
      },
      env,
    )
    const setup = (await res.json()) as Setup
    const enroll = await app.request(
      '/api/auth/totp/enroll',
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          challenge: setup.challenge,
          code: await codeNow(setup.secret, secure.clock.now),
        }),
      },
      env,
    )
    const cookie = enroll.headers.get('set-cookie') ?? ''
    expect(cookie).toMatch(/^__Host-n101_session=/)
    expect(cookie).toContain('Secure')
    expect(cookie).toContain('HttpOnly')
    secure.storage.close()
  })
})

describe('CSRF and CORS', () => {
  it('refuses a state-changing request from another origin', async () => {
    const res = await h.api('/sites', {
      method: 'POST',
      body: { domain: 'x.example.com' },
      origin: 'https://evil.example',
    })
    expect(res.status).toBe(403)
    expect((await h.storage.listSites('t_a')).map((s) => s.domain)).toEqual([
      'a.example.org',
    ])
  })

  it('also guards the sign-in endpoints', async () => {
    const res = await post(
      '/auth/login',
      { email: 'a@example.org', password: PASSWORD },
      { origin: 'https://evil.example' },
    )
    expect(res.status).toBe(403)
  })

  it('allows the portal, with credentials, and nobody else', async () => {
    const ok = await h.app.request('/api/sites', {
      method: 'OPTIONS',
      headers: {
        origin: 'http://localhost:3000',
        'access-control-request-method': 'POST',
      },
    })
    expect(ok.headers.get('access-control-allow-origin')).toBe(
      'http://localhost:3000',
    )
    expect(ok.headers.get('access-control-allow-credentials')).toBe('true')
    const bad = await h.app.request('/api/sites', {
      method: 'OPTIONS',
      headers: {
        origin: 'https://evil.example',
        'access-control-request-method': 'POST',
      },
    })
    expect(bad.headers.get('access-control-allow-origin')).toBeNull()
  })
})

describe('known test account', () => {
  it('the fixture users can sign in with their password and code', async () => {
    const res = await post('/auth/login', {
      email: 'a@example.org',
      password: PASSWORD,
    })
    const { challenge } = await jsonOf<{ challenge: string }>(res)
    h.clock.now += 120_000
    const done = await post('/auth/totp', {
      challenge,
      code: await codeNow(TOTP_SECRET, h.clock.now),
    })
    expect(done.status).toBe(200)
  })
})
