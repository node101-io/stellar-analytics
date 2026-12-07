/**
 * Coarse user agent classes. The raw string is used here and then forgotten:
 * only the three class names leave this module (docs/PRIVACY.md rule 2).
 * No versions, on purpose: they would make the combination more identifying.
 */

export interface UaClass {
  browser: string
  os: string
  device: 'Desktop' | 'Mobile' | 'Tablet'
}

export function parseUserAgent(ua: string): UaClass {
  return { browser: browserOf(ua), os: osOf(ua), device: deviceOf(ua) }
}

function browserOf(ua: string): string {
  if (/Edg(e|A|iOS)?\//.test(ua)) return 'Edge'
  if (/OPR\/|Opera/.test(ua)) return 'Opera'
  if (/SamsungBrowser\//.test(ua)) return 'Samsung Internet'
  if (/Firefox\/|FxiOS\//.test(ua)) return 'Firefox'
  if (/Chrome\/|CriOS\//.test(ua)) return 'Chrome'
  if (/Safari\//.test(ua) && /Version\//.test(ua)) return 'Safari'
  return 'Other'
}

function osOf(ua: string): string {
  if (/Windows/.test(ua)) return 'Windows'
  if (/Android/.test(ua)) return 'Android'
  if (/iPhone|iPad|iPod/.test(ua)) return 'iOS'
  if (/CrOS/.test(ua)) return 'ChromeOS'
  if (/Mac OS X|Macintosh/.test(ua)) return 'macOS'
  if (/Linux|X11/.test(ua)) return 'Linux'
  return 'Other'
}

function deviceOf(ua: string): UaClass['device'] {
  if (/iPad|Tablet/.test(ua)) return 'Tablet'
  if (/Android/.test(ua) && !/Mobile/.test(ua)) return 'Tablet'
  if (/Mobi|iPhone|iPod|Android/.test(ua)) return 'Mobile'
  return 'Desktop'
}

/**
 * Basic automation check (not bot scoring): known tool and crawler markers,
 * plus an empty user agent. A match labels the event "suspect"; it is kept.
 */
const AUTOMATION =
  /bot\b|bot[/;)]|crawl|spider|slurp|headless|phantom|puppeteer|playwright|selenium|webdriver|curl\/|wget|python-|httpclient|axios|node-fetch|undici|go-http|okhttp\/|java\/|libwww|scrapy|lighthouse|facebookexternalhit/i

export function looksAutomated(ua: string): boolean {
  return ua.trim() === '' || AUTOMATION.test(ua)
}
