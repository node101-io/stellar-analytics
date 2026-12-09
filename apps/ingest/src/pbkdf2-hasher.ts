import type { PasswordHasher } from './password.ts'

/**
 * Web Crypto implementation, for Cloudflare Workers (node:crypto scrypt is not
 * available there). PBKDF2-HMAC-SHA256 with a 16-byte salt and a 32-byte key.
 * Workers refuse more than 100,000 iterations, which is what we use.
 * Format: `pbkdf2-sha256$iterations$salt$hash` (hex).
 *
 * It only verifies its own hashes: a `scrypt$...` hash made by the Node
 * service cannot be checked on Workers, so accounts move by reseeding.
 */

export const PBKDF2_MAX_ITERATIONS = 100_000
const PREFIX = 'pbkdf2-sha256'

const encoder = new TextEncoder()

const toHex = (bytes: Uint8Array) =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')

function fromHex(hex: string): Uint8Array<ArrayBuffer> | null {
  if (hex.length % 2 !== 0 || !/^[0-9a-f]*$/i.test(hex)) return null
  const out = new Uint8Array(hex.length / 2)
  for (let i = 0; i < out.length; i++)
    out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16)
  return out
}

async function derive(
  password: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number,
): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password.normalize('NFKC')),
    'PBKDF2',
    false,
    ['deriveBits'],
  )
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    key,
    256,
  )
  return new Uint8Array(bits)
}

/** Compares every byte, so the time taken does not reveal where they differ. */
function equal(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= (a[i] ?? 0) ^ (b[i] ?? 0)
  return diff === 0
}

export function pbkdf2Hasher(
  iterations: number = PBKDF2_MAX_ITERATIONS,
): PasswordHasher {
  if (iterations > PBKDF2_MAX_ITERATIONS)
    throw new Error(
      `Workers allow at most ${PBKDF2_MAX_ITERATIONS} iterations.`,
    )
  return {
    async hash(password) {
      const salt = crypto.getRandomValues(new Uint8Array(16))
      const key = await derive(password, salt, iterations)
      return `${PREFIX}$${iterations}$${toHex(salt)}$${toHex(key)}`
    },
    async verify(password, stored) {
      const [algo, iter, saltHex, keyHex] = stored.split('$')
      if (algo !== PREFIX || !iter || !saltHex || !keyHex) return false
      const n = Number(iter)
      const salt = fromHex(saltHex)
      const expected = fromHex(keyHex)
      if (!Number.isInteger(n) || n < 1 || n > PBKDF2_MAX_ITERATIONS)
        return false
      if (!salt || !expected || expected.length !== 32) return false
      return equal(await derive(password, salt, n), expected)
    },
  }
}
