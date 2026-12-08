import { describe, expect, it } from 'vitest'
import { demoPageEnabled } from './demo-config.ts'

describe('demoPageEnabled', () => {
  it('is on for development and off for production by default', () => {
    expect(demoPageEnabled({}, false)).toBe(true)
    expect(demoPageEnabled({}, true)).toBe(false)
  })

  it('a hosted demo turns it on in production on purpose', () => {
    expect(demoPageEnabled({ ENABLE_DEMO: 'true' }, true)).toBe(true)
  })

  it('false always wins, and unknown values change nothing', () => {
    expect(demoPageEnabled({ ENABLE_DEMO: 'false' }, false)).toBe(false)
    expect(demoPageEnabled({ ENABLE_DEMO: 'yes' }, true)).toBe(false)
    expect(demoPageEnabled({ ENABLE_DEMO: '' }, false)).toBe(true)
  })
})
