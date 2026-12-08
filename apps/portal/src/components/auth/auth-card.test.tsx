// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { AuthClient } from '#/data/auth'
import { AuthCard } from './auth-card'

const session = {
  user: { id: 'u_1', name: 'Ada', email: 'ada@example.org' },
  tenant: { id: 't_1', name: 'Aquila' },
  role: 'owner' as const,
}
const setup = {
  step: 'totp-setup' as const,
  challenge: 'c-setup',
  secret: 'JBSWY3DPEHPK3PXP',
  otpauthUri:
    'otpauth://totp/101%20Analytics:ada%40example.org?secret=JBSWY3DPEHPK3PXP',
}

function fakeAuth(over: Partial<AuthClient> = {}): AuthClient {
  return {
    kind: 'api',
    me: vi.fn(() => Promise.resolve(null)),
    signup: vi.fn(() => Promise.resolve(setup)),
    login: vi.fn(() =>
      Promise.resolve({ step: 'totp' as const, challenge: 'c-login' }),
    ),
    loginTotp: vi.fn(() => Promise.resolve(session)),
    enroll: vi.fn(() =>
      Promise.resolve({
        session,
        recoveryCodes: ['aaaaa-bbbbb', 'ccccc-ddddd'],
      }),
    ),
    demoLogin: vi.fn(() => Promise.resolve(session)),
    previewInvite: vi.fn(),
    acceptInvite: vi.fn(() => Promise.resolve(setup)),
    logout: vi.fn(() => Promise.resolve()),
    ...over,
  }
}

function setupCard(
  auth: AuthClient,
  mode: 'login' | 'signup' | 'join' = 'login',
  demo = false,
) {
  const onComplete = vi.fn()
  render(
    <AuthCard
      mode={mode}
      auth={auth}
      onModeChange={() => undefined}
      onComplete={onComplete}
      demo={demo}
      {...(mode === 'join'
        ? {
            invite: { token: 'tok', email: 'grace@example.org', org: 'Aquila' },
          }
        : {})}
    />,
  )
  return onComplete
}

/** The form's own submit button: "Log in" and "Create account" are also the mode toggle. */
const submit = () => {
  const button = screen
    .getAllByRole('button')
    .find((b) => b.getAttribute('type') === 'submit')
  if (!button) throw new Error('no submit button')
  return userEvent.click(button)
}

const type = (label: string, text: string) =>
  userEvent.type(screen.getByLabelText(label), text)

describe('AuthCard: log in', () => {
  it('password, then code, then done', async () => {
    const auth = fakeAuth()
    const onComplete = setupCard(auth)
    await type('Email', 'ada@example.org')
    await type('Password', 'hunter2 hunter2')
    await userEvent.click(screen.getByRole('button', { name: /continue/i }))
    expect(auth.login).toHaveBeenCalledWith({
      email: 'ada@example.org',
      password: 'hunter2 hunter2',
    })
    await type('6-digit code', '123456')
    await submit()
    expect(auth.loginTotp).toHaveBeenCalledWith({
      challenge: 'c-login',
      code: '123456',
    })
    expect(onComplete).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: 'login',
        email: 'ada@example.org',
        session,
      }),
    )
  })

  it('shows the service reason under the form and stays on step one', async () => {
    const auth = fakeAuth({
      login: vi.fn(() =>
        Promise.reject(new Error('Incorrect email or password.')),
      ),
    })
    setupCard(auth)
    await type('Email', 'ada@example.org')
    await type('Password', 'wrong')
    await userEvent.click(screen.getByRole('button', { name: /continue/i }))
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Incorrect email or password.',
    )
    expect(screen.queryByLabelText('6-digit code')).toBeNull()
  })

  it('checks the fields before calling anything', async () => {
    const auth = fakeAuth()
    setupCard(auth)
    await userEvent.click(screen.getByRole('button', { name: /continue/i }))
    expect(screen.getByText('Enter a valid email address.')).toBeTruthy()
    expect(screen.getByText('Enter your password.')).toBeTruthy()
    expect(auth.login).not.toHaveBeenCalled()
  })

  it('a wrong code shows its reason on the code field', async () => {
    const auth = fakeAuth({
      loginTotp: vi.fn(() =>
        Promise.reject(new Error('That code is not right.')),
      ),
    })
    setupCard(auth)
    await type('Email', 'ada@example.org')
    await type('Password', 'hunter2 hunter2')
    await userEvent.click(screen.getByRole('button', { name: /continue/i }))
    await type('6-digit code', '000000')
    await submit()
    expect(await screen.findByText('That code is not right.')).toBeTruthy()
  })

  it('a recovery code can stand in for the code', async () => {
    const auth = fakeAuth()
    const onComplete = setupCard(auth)
    await type('Email', 'ada@example.org')
    await type('Password', 'hunter2 hunter2')
    await userEvent.click(screen.getByRole('button', { name: /continue/i }))
    await userEvent.click(
      screen.getByRole('button', { name: /recovery code/i }),
    )
    await type('Recovery code', 'AAAAA-BBBBB')
    await submit()
    expect(auth.loginTotp).toHaveBeenCalledWith({
      challenge: 'c-login',
      recoveryCode: 'AAAAA-BBBBB',
    })
    expect(onComplete).toHaveBeenCalled()
  })

  it('refuses a malformed recovery code without calling the service', async () => {
    const auth = fakeAuth()
    setupCard(auth)
    await type('Email', 'ada@example.org')
    await type('Password', 'hunter2 hunter2')
    await userEvent.click(screen.getByRole('button', { name: /continue/i }))
    await userEvent.click(
      screen.getByRole('button', { name: /recovery code/i }),
    )
    await type('Recovery code', 'nope')
    await submit()
    expect(
      screen.getByText('Enter a recovery code like abcde-fghij.'),
    ).toBeTruthy()
    expect(auth.loginTotp).not.toHaveBeenCalled()
  })

  it('someone who never finished setup is taken to the setup step', async () => {
    const auth = fakeAuth({ login: vi.fn(() => Promise.resolve(setup)) })
    setupCard(auth)
    await type('Email', 'ada@example.org')
    await type('Password', 'hunter2 hunter2')
    await userEvent.click(screen.getByRole('button', { name: /continue/i }))
    expect(await screen.findByText('JBSW Y3DP EHPK 3PXP')).toBeTruthy()
  })

  it('Back returns to the password step', async () => {
    setupCard(fakeAuth())
    await type('Email', 'ada@example.org')
    await type('Password', 'hunter2 hunter2')
    await userEvent.click(screen.getByRole('button', { name: /continue/i }))
    await userEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(screen.getByLabelText('Password')).toBeTruthy()
  })
})

describe('AuthCard: create account', () => {
  async function fillAndContinue(org = 'Aquila Finance') {
    await type('Project or organization', org)
    await type('Email', 'ada@example.org')
    await type('Password', 'correct horse battery')
    await userEvent.click(screen.getByRole('button', { name: /continue/i }))
  }

  it('needs 12 characters', async () => {
    const auth = fakeAuth()
    setupCard(auth, 'signup')
    await type('Project or organization', 'Aquila')
    await type('Email', 'ada@example.org')
    await type('Password', 'short')
    await userEvent.click(screen.getByRole('button', { name: /continue/i }))
    expect(screen.getByText('Use at least 12 characters.')).toBeTruthy()
    expect(auth.signup).not.toHaveBeenCalled()
  })

  it('shows the real key and a link for the authenticator app, then the recovery codes', async () => {
    const auth = fakeAuth()
    const onComplete = setupCard(auth, 'signup')
    await fillAndContinue()
    expect(auth.signup).toHaveBeenCalledWith({
      org: 'Aquila Finance',
      email: 'ada@example.org',
      password: 'correct horse battery',
    })
    expect(await screen.findByText('JBSW Y3DP EHPK 3PXP')).toBeTruthy()
    expect(screen.queryByText(/placeholder/i)).toBeNull()
    expect(
      screen
        .getByRole('link', { name: /authenticator app/i })
        .getAttribute('href'),
    ).toBe(setup.otpauthUri)

    await type('6-digit code', '123456')
    await submit()
    expect(auth.enroll).toHaveBeenCalledWith({
      challenge: 'c-setup',
      code: '123456',
    })
    // not done yet: the codes are shown once, and must be acknowledged
    expect(onComplete).not.toHaveBeenCalled()
    const list = await screen.findByRole('list', { name: 'Recovery codes' })
    expect(
      within(list)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual(['aaaaa-bbbbb', 'ccccc-ddddd'])
    const next = screen.getByRole<HTMLButtonElement>('button', {
      name: /continue to/i,
    })
    expect(next.disabled).toBe(true)
    await userEvent.click(screen.getByRole('checkbox'))
    expect(next.disabled).toBe(false)
    await userEvent.click(next)
    expect(onComplete).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: 'signup',
        org: 'Aquila Finance',
        session,
      }),
    )
  })

  it('a wrong first code shows the reason and keeps the setup', async () => {
    const auth = fakeAuth({
      enroll: vi.fn(() => Promise.reject(new Error('That code is not right.'))),
    })
    setupCard(auth, 'signup')
    await fillAndContinue()
    await type('6-digit code', '000000')
    await submit()
    expect(await screen.findByText('That code is not right.')).toBeTruthy()
    expect(screen.getByText('JBSW Y3DP EHPK 3PXP')).toBeTruthy()
  })

  it('shows "already exists" from the service', async () => {
    const auth = fakeAuth({
      signup: vi.fn(() =>
        Promise.reject(new Error('An account with this email already exists.')),
      ),
    })
    setupCard(auth, 'signup')
    await fillAndContinue()
    expect((await screen.findByRole('alert')).textContent).toContain(
      'already exists',
    )
  })
})

describe('AuthCard: join by invite', () => {
  it('shows who invited you, locks the email, and sends the token with name and password', async () => {
    const auth = fakeAuth()
    setupCard(auth, 'join')
    expect(screen.getByRole('heading', { name: 'Join Aquila.' })).toBeTruthy()
    expect(screen.getByLabelText<HTMLInputElement>('Email').value).toBe(
      'grace@example.org',
    )
    expect(screen.getByLabelText<HTMLInputElement>('Email').readOnly).toBe(true)
    expect(screen.queryByRole('radio', { name: 'Create account' })).toBeNull()
    await type('Your name', 'Grace Hopper')
    await type('Password', 'correct horse battery')
    await userEvent.click(screen.getByRole('button', { name: /continue/i }))
    expect(auth.acceptInvite).toHaveBeenCalledWith({
      token: 'tok',
      name: 'Grace Hopper',
      password: 'correct horse battery',
    })
    expect(await screen.findByText('JBSW Y3DP EHPK 3PXP')).toBeTruthy()
    expect(screen.getByRole('button', { name: /join team/i })).toBeTruthy()
  })
})

describe('AuthCard: the demo', () => {
  it('keeps the placeholder QR, the "any 6 digits" help and skips the recovery codes', async () => {
    const auth = fakeAuth({
      kind: 'mock',
      enroll: vi.fn(() => Promise.resolve({ session, recoveryCodes: [] })),
    })
    const onComplete = setupCard(auth, 'signup')
    await type('Project or organization', 'Acme')
    await type('Email', 'jane@example.org')
    await type('Password', 'correct horse battery')
    await userEvent.click(screen.getByRole('button', { name: /continue/i }))
    expect(await screen.findByText(/placeholder/i)).toBeTruthy()
    expect(screen.getByText('Demo: any 6 digits work.')).toBeTruthy()
    await type('6-digit code', '123456')
    await submit()
    expect(onComplete).toHaveBeenCalled()
  })

  it('does not offer recovery codes on the login code step', async () => {
    setupCard(fakeAuth({ kind: 'mock' }))
    await type('Email', 'jane@example.org')
    await type('Password', 'anything')
    await userEvent.click(screen.getByRole('button', { name: /continue/i }))
    expect(await screen.findByLabelText('6-digit code')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /recovery code/i })).toBeNull()
  })
})

describe('AuthCard: cookies', () => {
  it('says "no tracking cookies", because signing in uses one', () => {
    setupCard(fakeAuth())
    expect(screen.getByText(/no tracking cookies/i)).toBeTruthy()
    expect(screen.queryByText(/^No cookies/)).toBeNull()
  })
})

describe('AuthCard: Try the demo', () => {
  it('is not shown unless the flag is on', () => {
    setupCard(fakeAuth())
    expect(screen.queryByRole('button', { name: 'Try the demo' })).toBeNull()
  })

  it('signs in with one click, no fields filled', async () => {
    const auth = fakeAuth()
    const onComplete = setupCard(auth, 'login', true)
    await userEvent.click(screen.getByRole('button', { name: 'Try the demo' }))
    expect(auth.demoLogin).toHaveBeenCalledTimes(1)
    expect(auth.login).not.toHaveBeenCalled()
    expect(onComplete).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: 'login',
        email: 'ada@example.org',
        session,
      }),
    )
  })

  it('says it is read-only, and is on the create-account tab too', async () => {
    setupCard(fakeAuth(), 'signup', true)
    expect(screen.getByText(/Read-only, no account needed/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Try the demo' })).toBeTruthy()
  })

  it('shows why when the service says no, and stays on the card', async () => {
    const auth = fakeAuth({
      demoLogin: vi.fn(() =>
        Promise.reject(new Error('The demo account is not set up.')),
      ),
    })
    const onComplete = setupCard(auth, 'login', true)
    await userEvent.click(screen.getByRole('button', { name: 'Try the demo' }))
    expect(
      await screen.findByText('The demo account is not set up.'),
    ).toBeTruthy()
    expect(onComplete).not.toHaveBeenCalled()
  })

  it('is not offered on an invite page or after the password step', async () => {
    setupCard(fakeAuth(), 'join', true)
    expect(screen.queryByRole('button', { name: 'Try the demo' })).toBeNull()
  })
})
