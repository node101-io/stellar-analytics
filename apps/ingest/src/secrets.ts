import { fromHex, toHex } from './visitor-key.ts'

/**
 * Random tokens and encryption at rest (Web Crypto only).
 *
 * - Session, challenge and invite tokens are 256 random bits. Only their
 *   SHA-256 is stored, so a leaked database cannot be used to sign in.
 * - TOTP secrets must be readable again, so they are encrypted with AES-GCM
 *   under a server key (AUTH_SECRET_KEY, 32 random bytes as hex).
 */

const b64url = (bytes: Uint8Array): string =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')

export function newToken(): string {
  return b64url(crypto.getRandomValues(new Uint8Array(32)))
}

export function newSecretKeyHex(): string {
  return toHex(crypto.getRandomValues(new Uint8Array(32)))
}

async function aesKey(keyHex: string): Promise<CryptoKey> {
  if (!/^[0-9a-f]{64}$/i.test(keyHex))
    throw new Error('AUTH_SECRET_KEY must be 64 hex characters (32 bytes).')
  return crypto.subtle.importKey('raw', fromHex(keyHex), 'AES-GCM', false, [
    'encrypt',
    'decrypt',
  ])
}

/** `iv.ciphertext`, both hex. A fresh random IV every time. */
export async function encryptSecret(
  keyHex: string,
  plain: string,
): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const data = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      await aesKey(keyHex),
      new TextEncoder().encode(plain),
    ),
  )
  return `${toHex(iv)}.${toHex(data)}`
}

export async function decryptSecret(
  keyHex: string,
  packed: string,
): Promise<string> {
  const [iv, data] = packed.split('.')
  if (!iv || !data) throw new Error('Malformed secret')
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: fromHex(iv) },
    await aesKey(keyHex),
    fromHex(data),
  )
  return new TextDecoder().decode(plain)
}

const CODE_ALPHABET = 'abcdefghijklmnopqrstuvwxyz234567'

/** Eight codes like `k3f9a-x2m7q`. 50 bits each, one use each. */
export function newRecoveryCodes(count = 8): string[] {
  return Array.from({ length: count }, () => {
    const bytes = crypto.getRandomValues(new Uint8Array(10))
    const chars = [...bytes].map((b) => CODE_ALPHABET[b % 32])
    return `${chars.slice(0, 5).join('')}-${chars.slice(5).join('')}`
  })
}
