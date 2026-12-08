import { describe, expect, it } from 'vitest'
import { demoPageUrl } from './demo-link'

const site = { domain: 'demo.localhost', key: 'st_AbC12345' }

describe('demoPageUrl', () => {
  it("uses the site's own host on the tracker port, with the site key", () => {
    expect(demoPageUrl(site, 'http://localhost:8787')).toBe(
      'http://demo.localhost:8787/demo?site=st_AbC12345',
    )
  })

  it('works without a port and keeps the scheme', () => {
    expect(demoPageUrl(site, 'https://analytics.example')).toBe(
      'https://demo.localhost/demo?site=st_AbC12345',
    )
  })

  it("a hosted demo: the site is registered under the tracker's own hostname", () => {
    expect(
      demoPageUrl(
        { domain: 'api.example.org', key: 'st_x12345' },
        'https://api.example.org',
      ),
    ).toBe('https://api.example.org/demo?site=st_x12345')
    expect(
      demoPageUrl(
        { domain: 'api.example.org', key: 'st_x12345' },
        'https://api.example.org:8443',
      ),
    ).toBe('https://api.example.org:8443/demo?site=st_x12345')
  })

  it('has no demo page for other real domains, whose pages are not on the tracker host', () => {
    expect(
      demoPageUrl(
        { domain: 'aquila.finance', key: 'st_x12345' },
        'http://localhost:8787',
      ),
    ).toBeNull()
    expect(
      demoPageUrl(
        { domain: 'evil-localhost.com', key: 'st_x12345' },
        'http://localhost:8787',
      ),
    ).toBeNull()
  })

  it('accepts plain localhost and refuses a broken tracker origin', () => {
    expect(
      demoPageUrl(
        { domain: 'localhost', key: 'st_x12345' },
        'http://localhost:8787',
      ),
    ).toBe('http://localhost:8787/demo?site=st_x12345')
    expect(demoPageUrl(site, 'not a url')).toBeNull()
  })
})
