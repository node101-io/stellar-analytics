import { describe, expect, it } from 'vitest'
import { bindingTrackerAssets } from './asset-tracker-assets.ts'
import { dohResolveTxt, parseTxtData } from './doh-resolver.ts'
import { PBKDF2_MAX_ITERATIONS, pbkdf2Hasher } from './pbkdf2-hasher.ts'

describe('pbkdf2Hasher (Workers passwords)', () => {
  const hasher = pbkdf2Hasher(1000)

  it('verifies its own hash and refuses a wrong password', async () => {
    const stored = await hasher.hash('correct horse battery staple')
    expect(stored).toMatch(/^pbkdf2-sha256\$1000\$[0-9a-f]{32}\$[0-9a-f]{64}$/)
    expect(await hasher.verify('correct horse battery staple', stored)).toBe(
      true,
    )
    expect(await hasher.verify('correct horse battery stapler', stored)).toBe(
      false,
    )
  })

  it('salts every hash', async () => {
    expect(await hasher.hash('same')).not.toBe(await hasher.hash('same'))
  })

  it('treats scrypt and damaged hashes as no match', async () => {
    for (const stored of [
      'scrypt$65536,8,2$00$00',
      'pbkdf2-sha256$abc$00$00',
      `pbkdf2-sha256$${PBKDF2_MAX_ITERATIONS + 1}$00$${'0'.repeat(64)}`,
      'pbkdf2-sha256$1000$zz$00',
      '',
    ])
      expect(await hasher.verify('x', stored)).toBe(false)
  })

  it('refuses more iterations than Workers allow', () => {
    expect(() => pbkdf2Hasher(PBKDF2_MAX_ITERATIONS + 1)).toThrow()
  })
})

describe('DNS over HTTPS', () => {
  it('splits and unescapes TXT data', () => {
    expect(parseTxtData('"node101-verify=abc"')).toEqual(['node101-verify=abc'])
    expect(parseTxtData('"part one" "part two"')).toEqual([
      'part one',
      'part two',
    ])
    expect(parseTxtData('"say \\"hi\\"" "a\\032b"')).toEqual([
      'say "hi"',
      'a b',
    ])
  })

  it('returns TXT answers only, and throws on a DNS error', async () => {
    const answer = (body: unknown) =>
      Promise.resolve(new Response(JSON.stringify(body)))
    const ok = dohResolveTxt(() =>
      answer({
        Status: 0,
        Answer: [
          { type: 5, data: 'cname.example.' },
          { type: 16, data: '"node101-verify=tok"' },
        ],
      }),
    )
    expect(await ok('_node101-verify.example.org')).toEqual([
      ['node101-verify=tok'],
    ])
    const nx = dohResolveTxt(() => answer({ Status: 3 }))
    await expect(nx('missing.example.org')).rejects.toThrow()
  })
})

describe('bindingTrackerAssets', () => {
  const files: Record<string, string> = {
    '/v/1.0.0/sc.js': '/* tracker */',
    '/v/1.0.0/sc.js.sri': 'sha384-abc\n',
  }
  const assets = {
    fetch: async (input: Request | string) => {
      const path = new URL(typeof input === 'string' ? input : input.url)
        .pathname
      const body = files[path]
      return body === undefined
        ? new Response('not found', { status: 404 })
        : new Response(body)
    },
  }

  it('reads the code and its integrity hash', async () => {
    const t = bindingTrackerAssets(assets, '1.0.0')
    expect(await t.get('1.0.0')).toEqual({
      code: '/* tracker */',
      integrity: 'sha384-abc',
    })
  })

  it('answers null for unknown or non-semver versions', async () => {
    const t = bindingTrackerAssets(assets, '1.0.0')
    expect(await t.get('2.0.0')).toBeNull()
    expect(await t.get('../secret')).toBeNull()
  })
})
