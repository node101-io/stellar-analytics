import { describe, expect, it } from 'vitest'
import { newSalt, sha256Hex, visitorKey } from './visitor-key.ts'

describe('visitorKey', () => {
  const salt = newSalt()

  it('is stable for the same inputs', async () => {
    expect(await visitorKey(salt, '1.2.3.4', 'ua', 's1')).toBe(
      await visitorKey(salt, '1.2.3.4', 'ua', 's1'),
    )
  })

  it('changes with any input, including the salt', async () => {
    const base = await visitorKey(salt, '1.2.3.4', 'ua', 's1')
    for (const other of [
      await visitorKey(salt, '1.2.3.5', 'ua', 's1'),
      await visitorKey(salt, '1.2.3.4', 'ub', 's1'),
      await visitorKey(salt, '1.2.3.4', 'ua', 's2'),
      await visitorKey(newSalt(), '1.2.3.4', 'ua', 's1'),
    ])
      expect(other).not.toBe(base)
  })

  it('is 128 bits of hex and reveals no input', async () => {
    const key = await visitorKey(salt, '203.0.113.5', 'SecretUA', 's1')
    expect(key).toMatch(/^[0-9a-f]{32}$/)
    expect(key).not.toContain('203')
  })

  it('makes 64-hex-character random salts', () => {
    expect(newSalt()).toMatch(/^[0-9a-f]{64}$/)
    expect(newSalt()).not.toBe(newSalt())
  })

  it('hashes tokens', async () => {
    expect(await sha256Hex('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    )
  })
})
