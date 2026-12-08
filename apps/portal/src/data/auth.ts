import type {
  AcceptInviteInput,
  AuthStepResponse,
  EnrollInput,
  EnrollResult,
  InvitePreview,
  LoginInput,
  Session,
  SignUpInput,
  TotpLoginInput,
} from '@n101/schemas'
import {
  AuthStepResponse as AuthStepSchema,
  EnrollResult as EnrollResultSchema,
  InvitePreview as InvitePreviewSchema,
  Session as SessionSchema,
} from '@n101/schemas'
import { useSyncExternalStore } from 'react'
import { createHttp } from './api/http'
import type { Http } from './api/http'
import {
  getSession,
  nameFromEmail,
  signIn,
  signOut,
  useSession as useMockSession,
} from './session'

/**
 * Signing in. Two implementations behind one interface:
 *
 * - `ApiAuthClient`: the real thing. Password, then an authenticator code,
 *   then a session cookie the page cannot read.
 * - `MockAuthClient`: the phase 1 demo. Nothing is checked; any six digits pass.
 */
export interface AuthClient {
  readonly kind: 'mock' | 'api'
  /** The signed-in user, or null. */
  me: () => Promise<Session | null>
  signup: (input: SignUpInput) => Promise<AuthStepResponse>
  login: (input: LoginInput) => Promise<AuthStepResponse>
  /** Second step of a login. */
  loginTotp: (input: TotpLoginInput) => Promise<Session>
  /** Last step of sign-up or of accepting an invite. */
  enroll: (input: EnrollInput) => Promise<EnrollResult>
  /** One click into the read-only demo account. Only when the service allows it. */
  demoLogin: () => Promise<Session>
  previewInvite: (token: string) => Promise<InvitePreview>
  acceptInvite: (input: AcceptInviteInput) => Promise<AuthStepResponse>
  logout: () => Promise<void>
}

// ---------- the session the page knows about (api mode) ----------

let current: Session | null = null
let loaded = false
const listeners = new Set<() => void>()

export const sessionStore = {
  get: () => current,
  isLoaded: () => loaded,
  set(next: Session | null) {
    current = next
    loaded = true
    listeners.forEach((l) => l())
  },
  subscribe(cb: () => void) {
    listeners.add(cb)
    return () => listeners.delete(cb)
  },
}

// ---------- real ----------

export class ApiAuthClient implements AuthClient {
  readonly kind = 'api'
  private readonly http: Http

  constructor(opts: { baseUrl: string; fetch?: typeof fetch }) {
    this.http = createHttp({
      baseUrl: opts.baseUrl,
      ...(opts.fetch ? { fetch: opts.fetch } : {}),
    })
  }

  async me(): Promise<Session | null> {
    try {
      const res = await this.http.get('/auth/me')
      const session = SessionSchema.parse(await res.json())
      sessionStore.set(session)
      return session
    } catch (err) {
      if (err instanceof Error && 'status' in err && err.status === 401) {
        sessionStore.set(null)
        return null
      }
      throw err
    }
  }

  async signup(input: SignUpInput): Promise<AuthStepResponse> {
    return AuthStepSchema.parse(
      await (await this.http.post('/auth/signup', input)).json(),
    )
  }

  async login(input: LoginInput): Promise<AuthStepResponse> {
    return AuthStepSchema.parse(
      await (await this.http.post('/auth/login', input)).json(),
    )
  }

  async loginTotp(input: TotpLoginInput): Promise<Session> {
    const session = SessionSchema.parse(
      await (await this.http.post('/auth/totp', input)).json(),
    )
    sessionStore.set(session)
    return session
  }

  async enroll(input: EnrollInput): Promise<EnrollResult> {
    const result = EnrollResultSchema.parse(
      await (await this.http.post('/auth/totp/enroll', input)).json(),
    )
    sessionStore.set(result.session)
    return result
  }

  async demoLogin(): Promise<Session> {
    const session = SessionSchema.parse(
      await (await this.http.post('/auth/demo')).json(),
    )
    sessionStore.set(session)
    return session
  }

  async previewInvite(token: string): Promise<InvitePreview> {
    return InvitePreviewSchema.parse(
      await (
        await this.http.get(`/auth/invite/${encodeURIComponent(token)}`)
      ).json(),
    )
  }

  async acceptInvite(input: AcceptInviteInput): Promise<AuthStepResponse> {
    return AuthStepSchema.parse(
      await (await this.http.post('/auth/invite/accept', input)).json(),
    )
  }

  async logout(): Promise<void> {
    try {
      await this.http.post('/auth/logout')
    } finally {
      sessionStore.set(null)
    }
  }
}

// ---------- demo ----------

/** Stand-in for the demo: the same steps, nothing checked, no recovery codes. */
export class MockAuthClient implements AuthClient {
  readonly kind = 'mock'
  private pending: { email: string; org?: string } | null = null

  me(): Promise<Session | null> {
    return Promise.resolve(getSession())
  }

  signup(input: SignUpInput): Promise<AuthStepResponse> {
    this.pending = { email: input.email, org: input.org }
    return Promise.resolve({
      step: 'totp-setup',
      challenge: 'mock',
      secret: 'JBSWY3DPEHPK3PXP',
      otpauthUri: '',
    })
  }

  login(input: LoginInput): Promise<AuthStepResponse> {
    this.pending = { email: input.email }
    return Promise.resolve({ step: 'totp', challenge: 'mock' })
  }

  loginTotp(): Promise<Session> {
    return Promise.resolve(this.finish())
  }

  enroll(): Promise<EnrollResult> {
    return Promise.resolve({ session: this.finish(), recoveryCodes: [] })
  }

  demoLogin(): Promise<Session> {
    this.pending = { email: 'demo@example.org' }
    return Promise.resolve(this.finish())
  }

  previewInvite(): Promise<InvitePreview> {
    return Promise.reject(new Error('Invites are not available in the demo.'))
  }

  acceptInvite(): Promise<AuthStepResponse> {
    return Promise.reject(new Error('Invites are not available in the demo.'))
  }

  logout(): Promise<void> {
    signOut()
    return Promise.resolve()
  }

  private finish(): Session {
    const p = this.pending ?? { email: 'demo@example.org' }
    return signIn({ email: p.email, ...(p.org ? { org: p.org } : {}) })
  }
}

// ---------- which one ----------

export const IS_API = (import.meta.env.VITE_DATA_SOURCE ?? 'mock') === 'api'
/** Show the "Try the demo" button (the service must also have DEMO_LOGIN on). */
export const DEMO_LOGIN = import.meta.env.VITE_DEMO_LOGIN === 'true'
/** Statistics refresh interval in ms for api mode; 0 means the default (15 s). */
export const REFRESH_MS = Number(import.meta.env.VITE_REFRESH_MS) || 0
export const API_URL: string =
  import.meta.env.VITE_API_URL ?? 'http://localhost:8787'

export const authClient: AuthClient = IS_API
  ? new ApiAuthClient({ baseUrl: API_URL })
  : new MockAuthClient()

/** For route guards: resolves the session once, from memory when it is known. */
export async function ensureSession(): Promise<Session | null> {
  // On the server there is no browser session to ask about.
  if (typeof window === 'undefined') return null
  if (!IS_API) return getSession()
  return sessionStore.isLoaded() ? sessionStore.get() : authClient.me()
}

function useApiSession(): Session | null {
  return useSyncExternalStore(
    sessionStore.subscribe,
    sessionStore.get,
    () => null,
  )
}

/** The signed-in user. Same hook in both modes; the choice is made once at start-up. */
export const useSession: () => Session | null = IS_API
  ? useApiSession
  : useMockSession

export { nameFromEmail }
