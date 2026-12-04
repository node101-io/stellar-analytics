import { describe, expect, it } from 'vitest'
import { validateErasure } from './erasure-section'

const TODAY = '2026-12-04'
const blank = { from: '', to: '', prefix: '' }

describe('validateErasure', () => {
  it('requires both dates for a range', () => {
    expect(validateErasure('range', blank, TODAY)).toMatch(/start and end/)
    expect(
      validateErasure('range', { ...blank, from: '2026-11-01' }, TODAY),
    ).toMatch(/start and end/)
  })
  it('rejects inverted and future ranges', () => {
    expect(
      validateErasure(
        'range',
        { ...blank, from: '2026-11-10', to: '2026-11-01' },
        TODAY,
      ),
    ).toMatch(/not be after/)
    expect(
      validateErasure(
        'range',
        { ...blank, from: '2026-11-01', to: '2026-12-31' },
        TODAY,
      ),
    ).toMatch(/future/)
  })
  it('accepts a valid range', () => {
    expect(
      validateErasure(
        'range',
        { ...blank, from: '2026-11-01', to: '2026-11-30' },
        TODAY,
      ),
    ).toBeNull()
  })
  it('path prefix must start with / and be a plain path', () => {
    expect(
      validateErasure('path', { ...blank, prefix: 'account/' }, TODAY),
    ).toMatch(/start with/)
    expect(
      validateErasure('path', { ...blank, prefix: '/a?x=1' }, TODAY),
    ).toMatch(/no query/)
    expect(
      validateErasure('path', { ...blank, prefix: '/has space' }, TODAY),
    ).toMatch(/no query/)
    expect(
      validateErasure('path', { ...blank, prefix: '/account/' }, TODAY),
    ).toBeNull()
  })
})
