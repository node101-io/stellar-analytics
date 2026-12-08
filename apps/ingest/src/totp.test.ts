import { describe, expect, it } from 'vitest'
import {
  decryptSecret,
  encryptSecret,
  newRecoveryCodes,
  newToken,
} from './secrets.ts'
import { scryptHasher } from './scrypt-hasher.ts'
import {
  base32Decode,
  base32Encode,
  newTotpSecret,
  otpauthUri,
  stepOf,
  totpCode,
  verifyTotp,
} from './totp.ts'

// RFC 6238 appendix B, SHA-1 secret "12345678901234567890". The RFC lists
// 8-digit codes; ours are the last 6 digits of the same value.
const RFC_SECRET = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ'
const RFC_VECTORS: [number, string][] = [
  [59, '287082'],
  [1_111_111_109, '081804'],
  [1_111_111_111, '050471'],
  [1_234_567_890, '005924'],
  [2_000_000_000, '279037'],
  [20_000_000_000, '353130'],
]

describe('totp', () => {
  it.each(RFC_VECTORS)(
    'matches the RFC 6238 vector at t=%i',
    async (seconds, expected) => {
      expect(await totpCode(RFC_SECRET, stepOf(seconds * 1000))).toBe(expected)
    },
  )

  it('round-trips base32 and makes 160-bit secrets', () => {
    const bytes = new Uint8Array([0, 1, 2, 250, 251, 252, 253, 254, 255])
    expect([...base32Decode(base32Encode(bytes))]).toEqual([...bytes])
    expect(base32Decode(' jbsw-y3dp ehpk 3pxp ').length).toBe(10)
    expect(newTotpSecret()).toMatch(/^[A-Z2-7]{32}$/)
    expect(() => base32Decode('not base32!')).toThrow()
  })

  it('accepts the current step and one either side, nothing further', async () => {
    const now = 1_700_000_000_000
    const step = stepOf(now)
    for (const s of [step - 1, step, step + 1])
      expect(
        await verifyTotp(RFC_SECRET, await totpCode(RFC_SECRET, s), now, null),
      ).toBe(s)
    for (const s of [step - 2, step + 2])
      expect(
        await verifyTotp(RFC_SECRET, await totpCode(RFC_SECRET, s), now, null),
      ).toBeNull()
  })

  it('refuses a step that was already used', async () => {
    const now = 1_700_000_000_000
    const step = stepOf(now)
    const code = await totpCode(RFC_SECRET, step)
    expect(await verifyTotp(RFC_SECRET, code, now, step)).toBeNull()
    expect(await verifyTotp(RFC_SECRET, code, now, step - 1)).toBe(step)
  })

  it('refuses wrong and malformed codes', async () => {
    expect(
      await verifyTotp(RFC_SECRET, '000000', 1_700_000_000_000, null),
    ).toBeNull()
    expect(
      await verifyTotp(RFC_SECRET, '12345', 1_700_000_000_000, null),
    ).toBeNull()
  })

  it('builds an otpauth URI that authenticator apps open', () => {
    const uri = new URL(
      otpauthUri('101 Analytics', 'ada@example.org', 'JBSWY3DPEHPK3PXP'),
    )
    expect(uri.protocol).toBe('otpauth:')
    expect(uri.host).toBe('totp')
    expect(decodeURIComponent(uri.pathname)).toBe(
      '/101 Analytics:ada@example.org',
    )
    expect(uri.searchParams.get('secret')).toBe('JBSWY3DPEHPK3PXP')
    expect(uri.searchParams.get('issuer')).toBe('101 Analytics')
    expect(uri.searchParams.get('digits')).toBe('6')
    expect(uri.searchParams.get('period')).toBe('30')
  })
})

describe('secrets', () => {
  const KEY = '00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff'

  it('encrypts a secret so it is unreadable at rest and decrypts it back', async () => {
    const packed = await encryptSecret(KEY, 'JBSWY3DPEHPK3PXP')
    expect(packed).not.toContain('JBSWY3DPEHPK3PXP')
    expect(await decryptSecret(KEY, packed)).toBe('JBSWY3DPEHPK3PXP')
  })

  it('uses a fresh IV each time and fails under another key or after tampering', async () => {
    const a = await encryptSecret(KEY, 'x')
    expect(a).not.toBe(await encryptSecret(KEY, 'x'))
    const other = 'ff'.repeat(32)
    await expect(decryptSecret(other, a)).rejects.toThrow()
    const [iv, data] = a.split('.')
    await expect(
      decryptSecret(
        KEY,
        `${iv}.${(data ?? '').replace(/.$/, (c) => (c === '0' ? '1' : '0'))}`,
      ),
    ).rejects.toThrow()
    await expect(decryptSecret(KEY, 'garbage')).rejects.toThrow()
  })

  it('rejects a key of the wrong shape', async () => {
    await expect(encryptSecret('short', 'x')).rejects.toThrow('AUTH_SECRET_KEY')
  })

  it('makes unguessable tokens and well-formed recovery codes', () => {
    expect(newToken()).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(newToken()).not.toBe(newToken())
    const codes = newRecoveryCodes()
    expect(codes).toHaveLength(8)
    expect(new Set(codes).size).toBe(8)
    for (const c of codes) expect(c).toMatch(/^[a-z2-7]{5}-[a-z2-7]{5}$/)
  })
})

describe('scrypt hasher', () => {
  const hasher = scryptHasher({ N: 1 << 10, r: 8, p: 1 })

  it('verifies the right password only, and never stores it', async () => {
    const stored = await hasher.hash('correct horse battery staple')
    expect(stored.startsWith('scrypt$1024,8,1$')).toBe(true)
    expect(stored).not.toContain('correct')
    expect(await hasher.verify('correct horse battery staple', stored)).toBe(
      true,
    )
    expect(await hasher.verify('correct horse battery stapl', stored)).toBe(
      false,
    )
    expect(await hasher.verify('', stored)).toBe(false)
  })

  it('salts: the same password hashes differently each time', async () => {
    expect(await hasher.hash('same password!!')).not.toBe(
      await hasher.hash('same password!!'),
    )
  })

  it('treats equivalent Unicode forms as one password', async () => {
    const stored = await hasher.hash('café au lait 12345')
    expect(await hasher.verify('café au lait 12345', stored)).toBe(true)
  })

  it('refuses hashes it does not understand', async () => {
    for (const bad of [
      '',
      'plain',
      'argon2$x$y$z',
      'scrypt$1,1,1$zz$zz',
      'scrypt$0,0,0$aa$bb',
    ])
      expect(await hasher.verify('x', bad)).toBe(false)
  })
})
