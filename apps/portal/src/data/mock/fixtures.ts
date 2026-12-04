import type { Member, Session, Site, Tenant, User } from '@n101/schemas'
import type { MockScenario } from './store'

/**
 * Sample tenant from the design: Aquila Finance, a fictional Stellar DEX.
 * Everything here is invented. No real people, domains or addresses.
 */
export const MOCK_USER: User = {
  id: 'u_deniz',
  name: 'Deniz Aydın',
  email: 'deniz@aquila.finance',
}
export const MOCK_TENANT: Tenant = { id: 't_aquila', name: 'Aquila Finance' }
export const MOCK_SESSION: Session = {
  user: MOCK_USER,
  tenant: MOCK_TENANT,
  role: 'owner',
}

export const MOCK_MEMBERS: Member[] = [
  { ...MOCK_USER, role: 'owner', status: 'active' },
  {
    id: 'u_mira',
    name: 'Mira Okafor',
    email: 'mira@aquila.finance',
    role: 'member',
    status: 'active',
  },
  {
    id: 'u_jonas',
    name: 'Jonas Weber',
    email: 'jonas@aquila.finance',
    role: 'member',
    status: 'invited',
  },
]

export interface SiteProfile {
  /** Peak-normal unique visitors per day (verified). */
  baseVisitors: number
  /** Continuous daily growth rate. */
  trendPerDay: number
  /** Pages viewed per visitor per day. */
  pagesPerVisitor: number
  /** First day with data (YYYY-MM-DD). */
  startDate: string
}

export const PROFILES: Record<string, SiteProfile> = {
  st_7Kq2Xm: {
    baseVisitors: 1480,
    trendPerDay: 0.0032,
    pagesPerVisitor: 2.9,
    startDate: '2026-01-12',
  },
  st_Lm4Qp8: {
    baseVisitors: 820,
    trendPerDay: 0.0021,
    pagesPerVisitor: 3.6,
    startDate: '2026-03-02',
  },
}

const FIRST_EVENT = '2026-01-12T10:21:00.000Z'

const FIXTURE_SITES: Site[] = [
  {
    id: 's_aquila',
    key: 'st_7Kq2Xm',
    domain: 'aquila.finance',
    name: 'Aquila Finance',
    status: 'verified',
    createdAt: '2026-01-12',
    verificationToken: '7Kq2Xm4Zp9TbLw',
    firstEventAt: FIRST_EVENT,
    storedEvents: 0,
  },
  {
    id: 's_aquila_app',
    key: 'st_Lm4Qp8',
    domain: 'app.aquila.finance',
    name: 'Aquila App',
    status: 'verified',
    createdAt: '2026-03-02',
    verificationToken: 'Lm4Qp8Rt2VnYc5',
    firstEventAt: '2026-03-02T08:03:00.000Z',
    storedEvents: 0,
  },
  {
    id: 's_aquila_testnet',
    key: 'st_Zx9Wd3',
    domain: 'testnet.aquila.finance',
    name: null,
    status: 'pending',
    createdAt: '2026-11-28',
    verificationToken: 'Zx9Wd3Hb6KfPs1',
    firstEventAt: null,
    storedEvents: 0,
  },
]

/** Sites the scenario starts with, before the user adds any. */
export function fixtureSites(scenario: MockScenario): Site[] {
  if (scenario === 'new-account') return []
  if (scenario === 'empty') {
    return FIXTURE_SITES.map((s) => ({
      ...s,
      firstEventAt: null,
      storedEvents: 0,
    }))
  }
  return FIXTURE_SITES
}

// ---------- breakdown distributions ----------

export interface Weighted {
  key: string
  /** Relative weight. Exclusive dimensions are normalised, pages are not. */
  w: number
}

export const REFERRERS: Weighted[] = [
  { key: 'Direct', w: 0.34 },
  { key: 'google.com', w: 0.26 },
  { key: 'x.com', w: 0.13 },
  { key: 'stellar.org', w: 0.09 },
  { key: 'reddit.com', w: 0.06 },
  { key: 'discord.com', w: 0.04 },
  { key: 'github.com', w: 0.03 },
  { key: 'coinmarketcap.com', w: 0.02 },
  { key: 't.me', w: 0.015 },
  { key: 'news.ycombinator.com', w: 0.01 },
]
export const COUNTRIES: Weighted[] = [
  { key: 'US', w: 0.22 },
  { key: 'TR', w: 0.11 },
  { key: 'DE', w: 0.08 },
  { key: 'GB', w: 0.07 },
  { key: 'IN', w: 0.06 },
  { key: 'NG', w: 0.06 },
  { key: 'BR', w: 0.05 },
  { key: 'NL', w: 0.05 },
  { key: 'SG', w: 0.05 },
  { key: 'FR', w: 0.04 },
  { key: 'AR', w: 0.03 },
  { key: 'PH', w: 0.03 },
  { key: 'IE', w: 0.02 },
]
export const BROWSERS: Weighted[] = [
  { key: 'Chrome', w: 0.56 },
  { key: 'Safari', w: 0.19 },
  { key: 'Firefox', w: 0.09 },
  { key: 'Edge', w: 0.08 },
  { key: 'Samsung Internet', w: 0.04 },
  { key: 'Opera', w: 0.02 },
  { key: 'Other', w: 0.02 },
]
export const OSES: Weighted[] = [
  { key: 'Windows', w: 0.32 },
  { key: 'macOS', w: 0.24 },
  { key: 'Android', w: 0.22 },
  { key: 'iOS', w: 0.14 },
  { key: 'Linux', w: 0.06 },
  { key: 'ChromeOS', w: 0.02 },
]
export const DEVICES: Weighted[] = [
  { key: 'Desktop', w: 0.58 },
  { key: 'Mobile', w: 0.39 },
  { key: 'Tablet', w: 0.03 },
]

/** Suspect traffic skews to hosting networks and headless Chrome on Linux. */
export const SUSPECT_REFERRERS: Weighted[] = [
  { key: 'Direct', w: 0.85 },
  { key: 'google.com', w: 0.1 },
  { key: 'x.com', w: 0.05 },
]
export const SUSPECT_COUNTRIES: Weighted[] = [
  { key: 'US', w: 0.4 },
  { key: 'DE', w: 0.2 },
  { key: 'SG', w: 0.15 },
  { key: 'NL', w: 0.1 },
  { key: 'IE', w: 0.1 },
  { key: 'FR', w: 0.05 },
]
export const SUSPECT_BROWSERS: Weighted[] = [
  { key: 'Chrome', w: 0.82 },
  { key: 'Firefox', w: 0.1 },
  { key: 'Other', w: 0.08 },
]
export const SUSPECT_OSES: Weighted[] = [
  { key: 'Linux', w: 0.7 },
  { key: 'Windows', w: 0.2 },
  { key: 'macOS', w: 0.1 },
]
export const SUSPECT_DEVICES: Weighted[] = [
  { key: 'Desktop', w: 0.97 },
  { key: 'Mobile', w: 0.03 },
]

export interface PageTemplate {
  w: number
  /** Raw URL as a browser would send it, before normalization. */
  raw: (rng: () => number, helpers: PageHelpers) => string
}
export interface PageHelpers {
  account: () => string
  contract: () => string
  hash: () => string
  int: () => number
}

export const PAGES: PageTemplate[] = [
  { w: 0.7, raw: () => '/' },
  { w: 0.55, raw: () => '/swap?from=XLM&to=USDC' },
  { w: 0.3, raw: () => '/pools' },
  { w: 0.24, raw: (_r, h) => `/account/${h.account()}` },
  { w: 0.14, raw: (_r, h) => `/pool/${h.int()}` },
  { w: 0.12, raw: (_r, h) => `/tx/${h.hash()}` },
  { w: 0.1, raw: () => '/docs/getting-started' },
  { w: 0.09, raw: () => '/docs/quickstart' },
  { w: 0.08, raw: (_r, h) => `/contract/${h.contract()}` },
  { w: 0.05, raw: () => '/blog/launch-announcement' },
  { w: 0.04, raw: () => '/governance' },
  { w: 0.03, raw: () => '/about' },
]
export const SUSPECT_PAGES: PageTemplate[] = [
  { w: 0.7, raw: () => '/' },
  { w: 0.2, raw: () => '/swap' },
  { w: 0.1, raw: () => '/docs/quickstart' },
]

export interface EventTemplate {
  name: string
  /** Events per unique visitor per day. */
  rate: number
}
export const EVENTS: EventTemplate[] = [
  { name: 'wallet_connect_click', rate: 0.42 },
  { name: 'swap_started', rate: 0.21 },
  { name: 'swap_completed', rate: 0.14 },
  { name: 'docs_cta_click', rate: 0.1 },
  { name: 'add_liquidity_click', rate: 0.08 },
  { name: 'claim_rewards', rate: 0.05 },
  { name: 'newsletter_signup', rate: 0.03 },
]
