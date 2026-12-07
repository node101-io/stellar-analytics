import { describe, expect, it } from 'vitest'
import { allowLocalhost, dnsVerifier } from './dns-verifier.ts'
import type { SiteRecord } from './storage.ts'

const site = (domain: string): SiteRecord => ({
  id: 's_1',
  tenantId: 't_1',
  key: 'st_abc12345',
  domain,
  name: null,
  status: 'pending',
  createdAt: '2026-12-01',
  verificationToken: 'tok123',
  firstEventAt: null,
  storedEvents: 0,
})

describe('dnsVerifier', () => {
  it('asks for _node101-verify.<domain> and accepts the exact value', async () => {
    const asked: string[] = []
    const v = dnsVerifier((name) => {
      asked.push(name)
      return Promise.resolve([['node101-verify=tok123']])
    })
    expect(await v.check(site('shop.example.org'))).toBe(true)
    expect(asked).toEqual(['_node101-verify.shop.example.org'])
  })

  it('joins a TXT value that DNS split into chunks and ignores other records', async () => {
    const v = dnsVerifier(() =>
      Promise.resolve([['v=spf1 -all'], ['node101-verify=', 'tok123 ']]),
    )
    expect(await v.check(site('a.example.org'))).toBe(true)
  })

  it('rejects a wrong token, a partial match and an empty answer', async () => {
    for (const answer of [
      [['node101-verify=other']],
      [['node101-verify=tok1234']],
      [['xnode101-verify=tok123']],
      [],
    ])
      expect(
        await dnsVerifier(() => Promise.resolve(answer)).check(
          site('a.example.org'),
        ),
      ).toBe(false)
  })

  it('treats DNS errors (not found, timeout) as not verified', async () => {
    const v = dnsVerifier(() => Promise.reject(new Error('queryTxt ENOTFOUND')))
    expect(await v.check(site('a.example.org'))).toBe(false)
  })
})

describe('allowLocalhost', () => {
  const never = dnsVerifier(() => Promise.reject(new Error('no')))
  const v = allowLocalhost(never)

  it('accepts only localhost names without DNS', async () => {
    expect(await v.check(site('demo.localhost'))).toBe(true)
    expect(await v.check(site('localhost'))).toBe(true)
    expect(await v.check(site('evil-localhost.com'))).toBe(false)
    expect(await v.check(site('localhost.example.org'))).toBe(false)
  })

  it('still verifies real domains through DNS', async () => {
    const ok = allowLocalhost(
      dnsVerifier(() => Promise.resolve([['node101-verify=tok123']])),
    )
    expect(await ok.check(site('shop.example.org'))).toBe(true)
  })
})
