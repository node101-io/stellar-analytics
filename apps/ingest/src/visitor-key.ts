/**
 * The daily visitor key (docs/PRIVACY.md rule 3):
 *
 *   HMAC-SHA256(daily_salt, ip | user_agent | site_id)
 *
 * The salt is random and replaced every UTC day; old salts are deleted. Once
 * the salt is gone nobody can recompute a key, so the rows of different days
 * cannot be linked to each other or to an IP. Uses Web Crypto only, so the
 * same code runs on Node and on Workers.
 */

const encoder = new TextEncoder()

export const toHex = (bytes: ArrayBuffer | Uint8Array): string =>
  [...new Uint8Array(bytes)]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')

export function fromHex(hex: string): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(hex.length / 2)
  for (let i = 0; i < out.length; i++)
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16)
  return out
}

export function newSalt(): string {
  return toHex(crypto.getRandomValues(new Uint8Array(32)))
}

export async function visitorKey(
  saltHex: string,
  ip: string,
  userAgent: string,
  siteId: string,
): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    fromHex(saltHex),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const mac = await crypto.subtle.sign(
    'HMAC',
    key,
    encoder.encode(`${ip}\n${userAgent}\n${siteId}`),
  )
  // 128 bits is plenty for one site and one day.
  return toHex(mac).slice(0, 32)
}

/** SHA-256 hex, used to store API tokens as hashes. */
export async function sha256Hex(text: string): Promise<string> {
  return toHex(await crypto.subtle.digest('SHA-256', encoder.encode(text)))
}
