import { describe, expect, it } from 'vitest'
import { looksAutomated, parseUserAgent } from './ua.ts'

const CASES: [string, string, string, string, string][] = [
  [
    'Chrome on Windows',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
    'Chrome',
    'Windows',
    'Desktop',
  ],
  [
    'Edge on Windows',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36 Edg/126.0.0.0',
    'Edge',
    'Windows',
    'Desktop',
  ],
  [
    'Safari on Mac',
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
    'Safari',
    'macOS',
    'Desktop',
  ],
  [
    'Safari on iPhone',
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
    'Safari',
    'iOS',
    'Mobile',
  ],
  [
    'Safari on iPad',
    'Mozilla/5.0 (iPad; CPU OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
    'Safari',
    'iOS',
    'Tablet',
  ],
  [
    'Chrome on Android phone',
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
    'Chrome',
    'Android',
    'Mobile',
  ],
  [
    'Chrome on Android tablet',
    'Mozilla/5.0 (Linux; Android 14; SM-X900) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
    'Chrome',
    'Android',
    'Tablet',
  ],
  [
    'Firefox on Linux',
    'Mozilla/5.0 (X11; Linux x86_64; rv:127.0) Gecko/20100101 Firefox/127.0',
    'Firefox',
    'Linux',
    'Desktop',
  ],
  [
    'Chrome on ChromeOS',
    'Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
    'Chrome',
    'ChromeOS',
    'Desktop',
  ],
  [
    'Opera',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36 OPR/111.0.0.0',
    'Opera',
    'Windows',
    'Desktop',
  ],
  ['unknown', 'SomethingNew/1.0', 'Other', 'Other', 'Desktop'],
]

describe('parseUserAgent', () => {
  it.each(CASES)('%s', (_n, ua, browser, os, device) => {
    expect(parseUserAgent(ua)).toEqual({ browser, os, device })
  })

  it('returns no version numbers', () => {
    const out = JSON.stringify(parseUserAgent(CASES[0]?.[1] ?? ''))
    expect(out).not.toMatch(/\d/)
  })
})

describe('looksAutomated', () => {
  it.each([
    'curl/8.7.1',
    'Wget/1.21',
    'python-requests/2.3',
    'Go-http-client/2.0',
    'Mozilla/5.0 (compatible; bingbot/2.0)',
    'node-fetch/1.0',
    'Scrapy/2.11',
    'Lighthouse',
    '  ',
  ])('flags %j', (ua) => expect(looksAutomated(ua)).toBe(true))
  it.each(CASES.slice(0, 10))('does not flag %s', (_name, ua) =>
    expect(looksAutomated(ua)).toBe(false),
  )
})
