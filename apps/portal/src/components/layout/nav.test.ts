import { describe, expect, it } from 'vitest'
import { activeNavKey } from './nav'

describe('activeNavKey', () => {
  it('maps pathnames to nav items', () => {
    expect(activeNavKey('/')).toBe('home')
    expect(activeNavKey('/sites')).toBe('sites')
    expect(activeNavKey('/sites/new')).toBe('sites')
    expect(activeNavKey('/sites/s_1')).toBe('sites')
    expect(activeNavKey('/sites/s_1/events')).toBe('events')
    expect(activeNavKey('/sites/s_1/settings')).toBe('settings')
    expect(activeNavKey('/login')).toBeNull()
  })
})
