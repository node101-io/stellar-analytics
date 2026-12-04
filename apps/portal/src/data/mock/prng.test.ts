import { describe, expect, it } from 'vitest'
import {
  fakeHash,
  fakeStrkey,
  hashParts,
  mulberry32,
  randFor,
  rngFor,
} from './prng'

describe('prng', () => {
  it('is deterministic for the same seed', () => {
    const a = mulberry32(42)
    const b = mulberry32(42)
    expect([a(), a(), a()]).toEqual([b(), b(), b()])
  })
  it('differs for different seeds and stays in [0, 1)', () => {
    const a = rngFor('site', '2026-12-01')
    const b = rngFor('site', '2026-12-02')
    expect(a()).not.toBe(b())
    for (let i = 0; i < 1000; i++) {
      const v = randFor('x', i)
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThan(1)
    }
  })
  it('hashParts separates part boundaries', () => {
    expect(hashParts('ab', 'c')).not.toBe(hashParts('a', 'bc'))
  })
  it('produces address-shaped fakes', () => {
    const rng = rngFor('t')
    expect(fakeStrkey(rng, 'G')).toMatch(/^G[A-Z2-7]{55}$/)
    expect(fakeStrkey(rng, 'C')).toMatch(/^C[A-Z2-7]{55}$/)
    expect(fakeStrkey(rng, 'M')).toMatch(/^M[A-Z2-7]{68}$/)
    expect(fakeHash(rng)).toMatch(/^[0-9a-f]{64}$/)
  })
})
