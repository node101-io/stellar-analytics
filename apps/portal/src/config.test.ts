import { describe, expect, it } from 'vitest'
import { APP_NAME, APP_NAME_PLAIN } from './config'

describe('config', () => {
  it('exposes the product name from a single place', () => {
    expect(APP_NAME).toBe('101·Analytics')
    expect(APP_NAME_PLAIN).not.toContain('·')
  })
})
