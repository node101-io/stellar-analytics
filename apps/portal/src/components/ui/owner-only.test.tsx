// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { signIn, signOut } from '#/data/session'
import { OwnerOnly } from './owner-only'

beforeEach(() => signOut())

describe('OwnerOnly', () => {
  it('shows its children to owners', () => {
    signIn({ email: 'a@b.co', role: 'owner' })
    render(<OwnerOnly>Add site</OwnerOnly>)
    expect(screen.getByText('Add site')).toBeTruthy()
  })

  it('hides them from read-only members (the demo account)', () => {
    signIn({ email: 'demo@example.org', role: 'member' })
    render(<OwnerOnly>Add site</OwnerOnly>)
    expect(screen.queryByText('Add site')).toBeNull()
  })

  it('hides them when nobody is signed in', () => {
    render(<OwnerOnly>Add site</OwnerOnly>)
    expect(screen.queryByText('Add site')).toBeNull()
  })
})
