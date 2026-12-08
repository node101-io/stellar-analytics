// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { ApiAuthClient, MockAuthClient, sessionStore } from './auth'
import { getSession, signOut } from './session'

interface Call {
  url: string
  method: string
  body: unknown
  credentials: RequestCredentials | undefined
}

function client(
  respond: (url: string, method: string) => { status?: number; json?: unknown },
) {
  const calls: Call[] = []
  const fetchImpl = ((url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    calls.push({
      url,
      method,
      body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined,
      credentials: init?.credentials,
    })
    const r = respond(url, method)
    return Promise.resolve(
      new Response(r.status === 204 ? null : JSON.stringify(r.json ?? {}), {
        status: r.status ?? 200,
      }),
    )
  }) as typeof fetch
  return {
    calls,
    auth: new ApiAuthClient({ baseUrl: 'http://api.test/', fetch: fetchImpl }),
  }
}

const session = {
  user: { id: 'u_1', name: 'Ada', email: 'ada@example.org' },
  tenant: { id: 't_1', name: 'Aquila' },
  role: 'owner',
}
const setup = {
  step: 'totp-setup',
  challenge: 'c1',
  secret: 'JBSWY3DPEHPK3PXP',
  otpauthUri: 'otpauth://totp/x',
}

beforeEach(() => sessionStore.set(null))

describe('ApiAuthClient', () => {
  it('asks who is signed in, with the cookie, and remembers the answer', async () => {
    const { auth, calls } = client(() => ({ json: session }))
    expect(await auth.me()).toEqual(session)
    expect(calls[0]).toMatchObject({
      url: 'http://api.test/api/auth/me',
      method: 'GET',
      credentials: 'include',
    })
    expect(sessionStore.get()).toEqual(session)
    expect(sessionStore.isLoaded()).toBe(true)
  })

  it('treats 401 as "nobody", not as an error', async () => {
    sessionStore.set(session as never)
    const { auth } = client(() => ({
      status: 401,
      json: { error: 'Unauthorized.' },
    }))
    expect(await auth.me()).toBeNull()
    expect(sessionStore.get()).toBeNull()
    expect(sessionStore.isLoaded()).toBe(true)
  })

  it('lets other failures through', async () => {
    const { auth } = client(() => ({ status: 500, json: { error: 'boom' } }))
    await expect(auth.me()).rejects.toThrow('boom')
  })

  it('sign-up posts the form and returns the two-factor setup', async () => {
    const { auth, calls } = client(() => ({ json: setup }))
    const step = await auth.signup({
      org: 'Aquila',
      email: 'ada@example.org',
      password: 'correct horse battery',
    })
    expect(step).toEqual(setup)
    expect(calls[0]).toMatchObject({
      url: 'http://api.test/api/auth/signup',
      method: 'POST',
      body: {
        org: 'Aquila',
        email: 'ada@example.org',
        password: 'correct horse battery',
      },
    })
    expect(sessionStore.get()).toBeNull() // not signed in until the first code
  })

  it('login returns the next step, and shows the service reason when refused', async () => {
    const ok = client(() => ({ json: { step: 'totp', challenge: 'c2' } }))
    expect(await ok.auth.login({ email: 'a@b.co', password: 'pw' })).toEqual({
      step: 'totp',
      challenge: 'c2',
    })
    const no = client(() => ({
      status: 401,
      json: { error: 'Incorrect email or password.' },
    }))
    await expect(
      no.auth.login({ email: 'a@b.co', password: 'x' }),
    ).rejects.toThrow('Incorrect email or password.')
  })

  it('finishing a login or setup signs the page in', async () => {
    const a = client(() => ({ json: session }))
    await a.auth.loginTotp({ challenge: 'c', code: '123456' })
    expect(sessionStore.get()).toEqual(session)
    sessionStore.set(null)
    const b = client(() => ({
      json: { session, recoveryCodes: ['aaaaa-bbbbb'] },
    }))
    const result = await b.auth.enroll({ challenge: 'c', code: '123456' })
    expect(result.recoveryCodes).toEqual(['aaaaa-bbbbb'])
    expect(sessionStore.get()).toEqual(session)
  })

  it('sends a recovery code in place of a code', async () => {
    const { auth, calls } = client(() => ({ json: session }))
    await auth.loginTotp({ challenge: 'c', recoveryCode: 'aaaaa-bbbbb' })
    expect(calls[0]?.body).toEqual({
      challenge: 'c',
      recoveryCode: 'aaaaa-bbbbb',
    })
  })

  it('the demo button signs in through its own endpoint, with the cookie', async () => {
    const { auth, calls } = client(() => ({
      json: { ...session, role: 'member' },
    }))
    const result = await auth.demoLogin()
    expect(result.role).toBe('member')
    expect(calls[0]).toMatchObject({
      url: 'http://api.test/api/auth/demo',
      method: 'POST',
      credentials: 'include',
    })
    expect(sessionStore.get()?.role).toBe('member')
  })

  it('shows the reason the demo is unavailable', async () => {
    const { auth } = client(() => ({
      status: 404,
      json: { error: 'Not found.' },
    }))
    await expect(auth.demoLogin()).rejects.toThrow('Not found.')
    expect(sessionStore.get()).toBeNull()
  })

  it('previews and accepts invites (token is encoded in the path)', async () => {
    const { auth, calls } = client((url) => ({
      json: url.includes('/accept')
        ? setup
        : { email: 'g@x.org', org: 'Aquila', role: 'member' },
    }))
    expect(await auth.previewInvite('a/b+c')).toEqual({
      email: 'g@x.org',
      org: 'Aquila',
      role: 'member',
    })
    expect(calls[0]?.url).toBe('http://api.test/api/auth/invite/a%2Fb%2Bc')
    expect(
      (
        await auth.acceptInvite({
          token: 't',
          name: 'Grace',
          password: 'correct horse battery',
        })
      ).step,
    ).toBe('totp-setup')
  })

  it('logging out forgets the session even when the call fails', async () => {
    sessionStore.set(session as never)
    const { auth } = client(() => ({ status: 500, json: { error: 'boom' } }))
    await expect(auth.logout()).rejects.toThrow()
    expect(sessionStore.get()).toBeNull()
  })

  it('rejects an answer that does not match the schema', async () => {
    const { auth } = client(() => ({ json: { step: 'nonsense' } }))
    await expect(
      auth.login({ email: 'a@b.co', password: 'pw' }),
    ).rejects.toThrow()
  })
})

describe('MockAuthClient (the demo)', () => {
  beforeEach(() => signOut())

  it('accepts any code, signs in, and has no recovery codes', async () => {
    const mock = new MockAuthClient()
    const step = await mock.signup({
      org: 'Acme',
      email: 'jane.doe@example.org',
      password: 'whatever it is',
    })
    expect(step.step).toBe('totp-setup')
    const result = await mock.enroll()
    expect(result.recoveryCodes).toEqual([])
    expect(getSession()).toMatchObject({
      user: { email: 'jane.doe@example.org' },
      tenant: { name: 'Acme' },
    })
    await mock.logout()
    expect(getSession()).toBeNull()
  })

  it('the demo button signs into the sample account', async () => {
    const mock = new MockAuthClient()
    const s = await mock.demoLogin()
    expect(s.user.email).toBe('demo@example.org')
    expect(getSession()?.user.email).toBe('demo@example.org')
  })

  it('has no invites', async () => {
    const mock = new MockAuthClient()
    await expect(mock.previewInvite()).rejects.toThrow('demo')
  })
})
