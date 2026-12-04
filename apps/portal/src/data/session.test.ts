// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { getSession, nameFromEmail, signIn, signOut } from './session'

describe('fake session', () => {
  beforeEach(() => {
    signOut()
  })
  it('starts signed out, signs in, persists, and signs out', () => {
    expect(getSession()).toBeNull()
    const s = signIn({ email: 'jane.doe@example.org', org: ' Acme ' })
    expect(s.user.email).toBe('jane.doe@example.org')
    expect(s.tenant.name).toBe('Acme')
    expect(s.role).toBe('owner')
    expect(getSession()?.user.name).toBe('Jane Doe')
    signOut()
    expect(getSession()).toBeNull()
  })
  it('falls back to the sample tenant name', () => {
    expect(signIn({ email: 'a@b.co' }).tenant.name).toBe('Aquila Finance')
  })
  it('derives a display name from the email', () => {
    expect(nameFromEmail('mira_okafor@x.org')).toBe('Mira Okafor')
    expect(nameFromEmail('@x.org')).toBe('Demo User')
  })
})
