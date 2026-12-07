import { describe, expect, it } from 'vitest'
import { RateLimiter } from './rate-limit.ts'

describe('RateLimiter', () => {
  const opts = { windowMs: 1000, suspectAfter: 2, rejectAfter: 4 }

  it('goes ok, suspect, reject within a window', () => {
    const r = new RateLimiter(opts)
    expect([1, 2, 3, 4, 5].map(() => r.hit('k', 0))).toEqual([
      'ok',
      'ok',
      'suspect',
      'suspect',
      'reject',
    ])
  })

  it('counts keys separately and resets after the window', () => {
    const r = new RateLimiter(opts)
    for (let i = 0; i < 5; i++) r.hit('a', 0)
    expect(r.hit('b', 0)).toBe('ok')
    expect(r.hit('a', 1000)).toBe('ok')
  })
})
