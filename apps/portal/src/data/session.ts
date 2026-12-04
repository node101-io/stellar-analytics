import type { Role, Session } from '@n101/schemas'
import { useSyncExternalStore } from 'react'

/**
 * FAKE session for phase 1 (no password check, no TOTP check). It only decides
 * what the UI shows. Real auth (email + password + TOTP) is post-MVP, and will
 * move this to server-side sessions. See docs/DECISIONS.md D-012.
 */

const KEY = 'n101.session.v1'
const listeners = new Set<() => void>()
let cached: { raw: string | null; value: Session | null } = {
  raw: null,
  value: null,
}

function read(): Session | null {
  if (typeof window === 'undefined') return null
  let raw: string | null = null
  try {
    raw = window.localStorage.getItem(KEY)
  } catch {
    return null
  }
  if (raw === cached.raw) return cached.value
  let value: Session | null = null
  try {
    value = raw ? (JSON.parse(raw) as Session) : null
  } catch {
    value = null
  }
  cached = { raw, value }
  return value
}

function write(session: Session | null): void {
  try {
    if (session) window.localStorage.setItem(KEY, JSON.stringify(session))
    else window.localStorage.removeItem(KEY)
  } catch {
    // blocked storage: session just won't persist
  }
  listeners.forEach((l) => l())
}

export function getSession(): Session | null {
  return read()
}

export function nameFromEmail(email: string): string {
  const local = email.split('@')[0] ?? ''
  return (
    local
      .split(/[._-]+/)
      .filter(Boolean)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ') || 'Demo User'
  )
}

export interface SignInInput {
  email: string
  /** Project or organization name. Only for sign-up. */
  org?: string
  role?: Role
}

export function signIn({ email, org, role = 'owner' }: SignInInput): Session {
  const session: Session = {
    user: { id: 'u_session', name: nameFromEmail(email), email },
    tenant: { id: 't_session', name: org?.trim() || 'Aquila Finance' },
    role,
  }
  write(session)
  return session
}

export function signOut(): void {
  write(null)
}

export function useSession(): Session | null {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    read,
    () => null,
  )
}
