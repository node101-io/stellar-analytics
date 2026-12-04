/** FNV-1a 32-bit hash of any number of string parts. */
export function hashParts(...parts: Array<string | number>): number {
  let h = 0x811c9dc5
  for (const ch of parts.join('\u001f')) {
    h ^= ch.codePointAt(0) ?? 0
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

/** Mulberry32: small, fast, deterministic. Returns floats in [0, 1). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Deterministic random stream for a set of keys, e.g. rngFor(siteKey, date, 'v'). */
export function rngFor(...parts: Array<string | number>): () => number {
  return mulberry32(hashParts(...parts))
}

/** One deterministic float for a key set. */
export function randFor(...parts: Array<string | number>): number {
  return rngFor(...parts)()
}

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
const B62 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
const HEX = '0123456789abcdef'

function pick(rng: () => number, alphabet: string, n: number): string {
  let out = ''
  for (let i = 0; i < n; i++)
    out += alphabet[Math.floor(rng() * alphabet.length)]
  return out
}

/** Stellar-address-shaped string. G..., C... are 56 chars, M... is 69. Not a valid key. */
export function fakeStrkey(rng: () => number, lead: 'G' | 'C' | 'M'): string {
  return lead + pick(rng, B32, lead === 'M' ? 68 : 55)
}
export const fakeHash = (rng: () => number): string => pick(rng, HEX, 64)
export const fakeAlnum = (rng: () => number, n: number): string =>
  pick(rng, B62, n)
