import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import type { PasswordHasher } from './password.ts'

/**
 * Node implementation: scrypt, 64 MiB of memory (N=2^16, r=8, p=2, the
 * OWASP-recommended cost). Format: `scrypt$N,r,p$salt$hash` (hex).
 */
export interface ScryptCost {
  N: number
  r: number
  p: number
}

export const DEFAULT_SCRYPT_COST: ScryptCost = { N: 1 << 16, r: 8, p: 2 }

function derive(
  password: string,
  salt: Buffer,
  c: ScryptCost,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(
      password.normalize('NFKC'),
      salt,
      64,
      { N: c.N, r: c.r, p: c.p, maxmem: 256 * c.N * c.r },
      (err, key) => (err ? reject(err) : resolve(key)),
    )
  })
}

export function scryptHasher(
  cost: ScryptCost = DEFAULT_SCRYPT_COST,
): PasswordHasher {
  return {
    async hash(password) {
      const salt = randomBytes(16)
      const key = await derive(password, salt, cost)
      return `scrypt$${cost.N},${cost.r},${cost.p}$${salt.toString('hex')}$${key.toString('hex')}`
    },
    async verify(password, stored) {
      const [algo, params, saltHex, keyHex] = stored.split('$')
      if (algo !== 'scrypt' || !params || !saltHex || !keyHex) return false
      const [N, r, p] = params.split(',').map(Number)
      if (!N || !r || !p) return false
      const expected = Buffer.from(keyHex, 'hex')
      try {
        const actual = await derive(password, Buffer.from(saltHex, 'hex'), {
          N,
          r,
          p,
        })
        return (
          expected.length === actual.length && timingSafeEqual(expected, actual)
        )
      } catch {
        // Parameters scrypt refuses: a damaged hash is simply not a match.
        return false
      }
    },
  }
}
