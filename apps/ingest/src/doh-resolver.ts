import type { ResolveTxt } from './dns-verifier.ts'

/**
 * TXT lookup over DNS-over-HTTPS (Cloudflare's JSON API), for Workers where
 * node:dns does not exist. Same shape as node's `resolveTxt`: one array of
 * chunks per record. Anything but a clean answer throws, which the verifier
 * treats as "not verified yet".
 */

const DOH_URL = 'https://cloudflare-dns.com/dns-query'
const TXT = 16

interface DohAnswer {
  type: number
  data: string
}

/** `"abc" "def"` -> ['abc', 'def']; backslash escapes are undone. */
export function parseTxtData(data: string): string[] {
  const chunks = [...data.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((m) =>
    (m[1] ?? '').replace(/\\(\d{3}|.)/g, (_, e: string) =>
      e.length === 3 ? String.fromCharCode(Number(e)) : e,
    ),
  )
  // Some resolvers return a single unquoted string.
  return chunks.length > 0 ? chunks : [data]
}

export function dohResolveTxt(
  fetchImpl: typeof fetch = (...args) => fetch(...args),
  timeoutMs = 4000,
): ResolveTxt {
  return async (name) => {
    const url = `${DOH_URL}?name=${encodeURIComponent(name)}&type=TXT`
    const res = await fetchImpl(url, {
      headers: { accept: 'application/dns-json' },
      signal: AbortSignal.timeout(timeoutMs),
    })
    if (!res.ok) throw new Error(`DoH answered ${res.status}`)
    const body = (await res.json()) as { Status?: number; Answer?: DohAnswer[] }
    if (body.Status !== 0) throw new Error(`DNS status ${body.Status}`)
    return (body.Answer ?? [])
      .filter((a) => a.type === TXT)
      .map((a) => parseTxtData(a.data))
  }
}
