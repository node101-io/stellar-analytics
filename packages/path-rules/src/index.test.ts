import { describe, expect, it } from 'vitest'
import {
  PLACEHOLDERS,
  containsSecretKey,
  containsStrkey,
  looksLikeToken,
  normalizePath,
  normalizeSegment,
  normalizeUrl,
} from './index'

// Real-looking Stellar strkeys (public documentation examples, no funds).
const G = 'GBZXN7PIRZGNMHGA7MUUUF4GWPY5AYPV6LY4UV2GL6VJGIQRXFDNMADI'
const S = 'SAV76USXIJOBMEQXPANUOQM6F5LIOTLPDIDVRJBFFE2MDJXG24TAPUU7'
const C = 'CA3D5KRYM6CB7OWQ6TWYRR3Z4T7GNZLKERYNZGGA5SOAOPIFY6YQGAXE'
const M =
  'MA7QYNF7SOWQ3GLR2BGMZEHXAVIRZA4KVWLTJJFC7MGXUA74P7UJVAAAAAAAAAAAAAAJ4'

describe('fixtures', () => {
  it('have the expected strkey shapes', () => {
    expect(G).toHaveLength(56)
    expect(S).toHaveLength(56)
    expect(C).toHaveLength(56)
    expect(M).toHaveLength(69)
  })
})

describe('rule 1: Stellar strkeys', () => {
  it('replaces a real-looking G address with {account}', () => {
    expect(normalizePath(`/account/${G}`)).toBe('/account/{account}')
  })
  it('replaces a C contract id with {contract}', () => {
    expect(normalizePath(`/contract/${C}`)).toBe('/contract/{contract}')
  })
  it('replaces a 69-char M address with {muxed}', () => {
    expect(normalizePath(`/muxed/${M}`)).toBe('/muxed/{muxed}')
  })
  it('replaces a secret key with {redacted} and the key never survives', () => {
    const out = normalizePath(`/import/${S}`)
    expect(out).toBe('/import/{redacted}')
    expect(out).not.toContain(S)
    expect(out).not.toContain(S.slice(0, 10))
  })
  it('catches addresses embedded in a segment (asset CODE:ISSUER)', () => {
    expect(normalizePath(`/asset/USDC:${G}`)).toBe('/asset/USDC:{account}')
  })
  it('catches percent-encoded addresses', () => {
    expect(normalizePath(`/account/${encodeURIComponent(G)}`)).toBe(
      '/account/{account}',
    )
  })
  it('catches the address inside a full URL', () => {
    expect(
      normalizePath(`https://aquila.finance/account/${G}?tab=txs#top`),
    ).toBe('/account/{account}')
  })
  it('does not touch a 56-char string that is not shaped like a key', () => {
    // Lowercase / wrong alphabet: not a strkey. (It is still over 40 chars, so rule 6 applies.)
    const lookalike = 'g'.repeat(56)
    expect(normalizeSegment(lookalike)).toBe(PLACEHOLDERS.token)
  })
  it('does not match inside a longer base32 run', () => {
    const longer = `${G}ABCDEFGH`
    expect(normalizeSegment(longer)).toBe(PLACEHOLDERS.token) // rule 6, not {account}
  })
  it('helpers detect strkeys without altering input', () => {
    expect(containsSecretKey(`x ${S} y`)).toBe(true)
    expect(containsSecretKey(G)).toBe(false)
    expect(containsStrkey(`/a/${G}`)).toBe(true)
    expect(containsStrkey('/docs/quickstart')).toBe(false)
  })
})

describe('rule 2: email-like', () => {
  it('replaces a plain email', () => {
    expect(normalizePath('/unsubscribe/jane.doe@example.org')).toBe(
      '/unsubscribe/{email}',
    )
  })
  it('replaces a percent-encoded email', () => {
    expect(normalizePath('/u/jane%40example.org')).toBe('/u/{email}')
  })
  it('replaces an email embedded after a prefix', () => {
    expect(normalizePath('/m/mailto:jane@example.org')).toBe(
      '/m/mailto:{email}',
    )
  })
  it('leaves handles without a domain alone', () => {
    expect(normalizePath('/@aquila')).toBe('/@aquila')
  })
})

describe('rule 3: UUID', () => {
  it('replaces a lowercase UUID', () => {
    expect(normalizePath('/orders/123e4567-e89b-12d3-a456-426614174000')).toBe(
      '/orders/{uuid}',
    )
  })
  it('replaces an uppercase UUID', () => {
    expect(normalizePath('/orders/123E4567-E89B-12D3-A456-426614174000')).toBe(
      '/orders/{uuid}',
    )
  })
  it('replaces an embedded UUID', () => {
    expect(
      normalizePath('/f/report-123e4567-e89b-12d3-a456-426614174000.pdf'),
    ).toBe('/f/report-{uuid}.pdf')
  })
})

describe('rule 4: long hex', () => {
  const h64 = 'a3f1c9d27b8e4f60a3f1c9d27b8e4f60a3f1c9d27b8e4f60a3f1c9d27b8e4f60'
  it('replaces a 64-char transaction hash', () => {
    expect(normalizePath(`/tx/${h64}`)).toBe('/tx/{hash}')
  })
  it('replaces exactly 32 hex chars', () => {
    expect(normalizePath(`/tx/${'ab'.repeat(16)}`)).toBe('/tx/{hash}')
  })
  it('keeps short hex-looking segments (under 24 chars)', () => {
    expect(normalizeSegment('abcdef0123456789abcd')).toBe(
      'abcdef0123456789abcd',
    )
  })
  it('31 hex chars is below the hash threshold but still caught as a token', () => {
    expect(normalizeSegment('abcdef0123456789abcdef0123456ab')).toBe(
      PLACEHOLDERS.token,
    )
  })
  it('replaces an uppercase hash and an embedded hash', () => {
    expect(normalizePath(`/tx/${h64.toUpperCase()}`)).toBe('/tx/{hash}')
    expect(normalizePath(`/r/receipt_${h64}.json`)).toBe(
      '/r/receipt_{hash}.json',
    )
  })
})

describe('rule 5: integers', () => {
  it('replaces pure integers', () => {
    expect(normalizePath('/ledger/51234987')).toBe('/ledger/{id}')
    expect(normalizePath('/pool/0')).toBe('/pool/{id}')
  })
  it('keeps segments that merely contain digits', () => {
    expect(normalizePath('/v2/pools')).toBe('/v2/pools')
    expect(normalizePath('/2026-12-04')).toBe('/2026-12-04')
  })
})

describe('rule 6: tokens and long segments', () => {
  it('replaces a segment longer than 40 chars', () => {
    expect(normalizePath(`/s/${'x'.repeat(41)}`)).toBe('/s/{token}')
  })
  it('keeps a segment of exactly 40 plain letters', () => {
    expect(normalizePath(`/s/${'x'.repeat(40)}`)).toBe(`/s/${'x'.repeat(40)}`)
  })
  it('replaces alphanumeric API-key-like segments', () => {
    expect(normalizePath('/verify/k9Xv2LmQ8rTz4WnB7cYd3HsP')).toBe(
      '/verify/{token}',
    )
  })
  it('replaces base64url-like segments with mixed case and digits', () => {
    expect(looksLikeToken('aB3_dE5-fG7hJ9kL1mN2pQ4rS')).toBe(true)
    expect(normalizePath('/r/aB3_dE5-fG7hJ9kL1mN2pQ4rS')).toBe('/r/{token}')
  })
  it('replaces a JWT', () => {
    expect(
      normalizePath('/cb/eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0In0.abc123'),
    ).toBe('/cb/{token}')
  })
  it('leaves readable slugs alone', () => {
    expect(normalizePath('/blog/2026-12-04-product-update')).toBe(
      '/blog/2026-12-04-product-update',
    )
    expect(normalizePath('/docs/getting-started')).toBe('/docs/getting-started')
    expect(looksLikeToken('quickstart')).toBe(false)
  })
})

describe('rule 7: query string and fragment', () => {
  it('drops the query string and fragment', () => {
    expect(normalizeUrl('/swap?from=XLM&to=USDC&amount=100#section')).toEqual({
      path: '/swap',
      utm: {},
    })
  })
  it('keeps only utm_source, utm_medium, utm_campaign', () => {
    expect(
      normalizeUrl(
        '/swap?utm_source=x&utm_medium=social&utm_campaign=launch&utm_term=drop&ref=abc',
      ),
    ).toEqual({
      path: '/swap',
      utm: { source: 'x', medium: 'social', campaign: 'launch' },
    })
  })
  it('never puts utm values into the path', () => {
    expect(normalizePath('/swap?utm_source=x')).toBe('/swap')
  })
  it('runs the segment rules on utm values (an address cannot leak through utm)', () => {
    const { utm } = normalizeUrl(
      `/?utm_source=${G}&utm_campaign=jane@example.org`,
    )
    expect(utm.source).toBe('{account}')
    expect(utm.campaign).toBe('{email}')
  })
  it('decodes plus signs and trims, and drops empty values', () => {
    expect(normalizeUrl('/?utm_campaign=spring+sale&utm_medium=').utm).toEqual({
      campaign: 'spring sale',
    })
  })
  it('caps utm values at 100 chars', () => {
    const { utm } = normalizeUrl(`/?utm_campaign=${'a b '.repeat(60)}`)
    expect(utm.campaign?.length).toBeLessThanOrEqual(100)
  })
  it('ignores query and fragment in a full URL, keeps utm', () => {
    expect(
      normalizeUrl('https://aquila.finance/pools?utm_source=reddit.com#x').utm,
    ).toEqual({
      source: 'reddit.com',
    })
  })
})

describe('path cleanup and ordering', () => {
  it('returns "/" for the root and for empty input', () => {
    expect(normalizePath('/')).toBe('/')
    expect(normalizePath('')).toBe('/')
    expect(normalizePath('?x=1')).toBe('/')
  })
  it('collapses repeated slashes and drops the trailing slash', () => {
    expect(normalizePath('//docs///quickstart/')).toBe('/docs/quickstart')
  })
  it('keeps case of ordinary segments', () => {
    expect(normalizePath('/Docs/QuickStart')).toBe('/Docs/QuickStart')
  })
  it('applies rules per segment in one path', () => {
    expect(normalizePath(`/account/${G}/tx/${'ab'.repeat(32)}/42`)).toBe(
      '/account/{account}/tx/{hash}/{id}',
    )
  })
  it('hash rule wins over integer for 32+ digit strings', () => {
    expect(normalizePath(`/n/${'1'.repeat(32)}`)).toBe('/n/{hash}')
  })
  it('survives malformed percent-encoding', () => {
    expect(normalizePath('/a/%E0%A4%A')).toBe('/a/%E0%A4%A')
  })
  it('is idempotent', () => {
    const once = normalizePath(`/account/${G}/tx/${'ab'.repeat(32)}/42`)
    expect(normalizePath(once)).toBe(once)
  })
})
