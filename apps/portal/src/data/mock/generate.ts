import { normalizePath } from '@n101/path-rules'
import type {
  BreakdownDimension,
  BreakdownRow,
  CustomEventRow,
  MetricValues,
  TimeseriesPoint,
  TrustFilter,
} from '@n101/schemas'
import type { DateRange } from '#/lib/date-range'
import { dayCount, eachDay, fromIsoDate } from '#/lib/date-range'
import type { SiteProfile, Weighted } from './fixtures'
import {
  BROWSERS,
  COUNTRIES,
  DEVICES,
  EVENTS,
  OSES,
  PAGES,
  REFERRERS,
  SUSPECT_BROWSERS,
  SUSPECT_COUNTRIES,
  SUSPECT_DEVICES,
  SUSPECT_OSES,
  SUSPECT_PAGES,
  SUSPECT_REFERRERS,
} from './fixtures'
import { fakeHash, fakeStrkey, randFor, rngFor } from './prng'

/**
 * Deterministic synthetic traffic. Every number is a pure function of
 * (site key, date, label), so the same date always gives the same data, in
 * any range, in any order. Visitors are counted per day, as in the real product.
 */

export interface Bucket {
  visitors: number
  pageViews: number
  visits: number
  bouncedVisits: number
  /** Sum of session seconds over all visits. */
  sessionSeconds: number
}
export interface DayStats {
  date: string
  verified: Bucket
  suspect: Bucket
}

const ZERO: Bucket = {
  visitors: 0,
  pageViews: 0,
  visits: 0,
  bouncedVisits: 0,
  sessionSeconds: 0,
}
const WEEKDAY = [0.78, 1.05, 1.12, 1.1, 1.08, 0.98, 0.8] // Sun..Sat
const TREND_REF = fromIsoDate('2026-10-01').getTime()
const DAY_MS = 86_400_000

export function dayStats(
  siteKey: string,
  profile: SiteProfile,
  date: string,
): DayStats {
  if (date < profile.startDate) return { date, verified: ZERO, suspect: ZERO }
  const r = (label: string) => randFor(siteKey, date, label)
  const d = fromIsoDate(date)
  const offset = (d.getTime() - TREND_REF) / DAY_MS
  const weekday = WEEKDAY[d.getUTCDay()] ?? 1
  const spike = r('spike') < 0.04 ? 1.5 : 1
  const visitors = Math.round(
    profile.baseVisitors *
      weekday *
      Math.exp(profile.trendPerDay * offset) *
      (0.88 + 0.24 * r('v')) *
      spike,
  )
  const pageViews = Math.round(
    visitors * profile.pagesPerVisitor * (0.92 + 0.16 * r('ppv')),
  )
  const visits = Math.round(visitors * (1.1 + 0.1 * r('vpv')))
  const bounce = 0.4 + 0.16 * (r('b') - 0.5)
  const verified: Bucket = {
    visitors,
    pageViews,
    visits,
    bouncedVisits: Math.round(visits * bounce),
    sessionSeconds: visits * (150 + 70 * r('s')),
  }
  const wave = r('wave') < 0.05
  const share = wave ? 0.18 + 0.1 * r('ws') : 0.03 + 0.05 * r('ss')
  const sVisits = Math.round(visits * share)
  const suspect: Bucket = {
    visitors: Math.round(visitors * share),
    pageViews: Math.round(pageViews * share * 1.6),
    visits: sVisits,
    bouncedVisits: Math.round(sVisits * 0.86),
    sessionSeconds: sVisits * 6,
  }
  return { date, verified, suspect }
}

export const sumBuckets = (a: Bucket, b: Bucket): Bucket => ({
  visitors: a.visitors + b.visitors,
  pageViews: a.pageViews + b.pageViews,
  visits: a.visits + b.visits,
  bouncedVisits: a.bouncedVisits + b.bouncedVisits,
  sessionSeconds: a.sessionSeconds + b.sessionSeconds,
})

/** Metrics for a set of days. Unique visitors: exact for one day, daily average otherwise. */
export function aggregate(days: DayStats[], trust: TrustFilter): MetricValues {
  let total = ZERO
  for (const d of days)
    total = sumBuckets(
      total,
      trust === 'all' ? sumBuckets(d.verified, d.suspect) : d.verified,
    )
  const n = Math.max(1, days.length)
  return {
    pageViews: total.pageViews,
    uniqueVisitors: Math.round(total.visitors / n),
    visits: total.visits,
    bounceRate: total.visits
      ? Math.min(100, (total.bouncedVisits / total.visits) * 100)
      : 0,
    avgSessionSeconds: total.visits ? total.sessionSeconds / total.visits : 0,
  }
}

export function suspectShare(days: DayStats[]): {
  suspect: number
  verified: number
  sharePct: number
} {
  let s = 0
  let v = 0
  for (const d of days) {
    s += d.suspect.pageViews
    v += d.verified.pageViews
  }
  return { suspect: s, verified: v, sharePct: s + v ? (s / (s + v)) * 100 : 0 }
}

export function daysFor(
  siteKey: string,
  profile: SiteProfile | undefined,
  range: DateRange,
): DayStats[] {
  return eachDay(range).map((date) =>
    profile
      ? dayStats(siteKey, profile, date)
      : { date, verified: ZERO, suspect: ZERO },
  )
}

export function timeseries(days: DayStats[]): TimeseriesPoint[] {
  return days.map((d) => ({
    date: d.date,
    pageViews: d.verified.pageViews,
    suspectPageViews: d.suspect.pageViews,
    uniqueVisitors: d.verified.visitors,
    visits: d.verified.visits,
    bounceRate: d.verified.visits
      ? Math.min(100, (d.verified.bouncedVisits / d.verified.visits) * 100)
      : 0,
    avgSessionSeconds: d.verified.visits
      ? d.verified.sessionSeconds / d.verified.visits
      : 0,
  }))
}

// ---------- breakdowns ----------

function distribution(
  dimension: Exclude<BreakdownDimension, 'page'>,
  suspect: boolean,
): Weighted[] {
  switch (dimension) {
    case 'referrer':
      return suspect ? SUSPECT_REFERRERS : REFERRERS
    case 'country':
      return suspect ? SUSPECT_COUNTRIES : COUNTRIES
    case 'browser':
      return suspect ? SUSPECT_BROWSERS : BROWSERS
    case 'os':
      return suspect ? SUSPECT_OSES : OSES
    case 'device':
      return suspect ? SUSPECT_DEVICES : DEVICES
  }
}

interface Acc {
  visitors: number
  pageViews: number
  normalized: boolean
}

export function breakdown(
  siteKey: string,
  days: DayStats[],
  dimension: BreakdownDimension,
  trust: TrustFilter,
  limit = 10,
): BreakdownRow[] {
  const acc = new Map<string, Acc>()
  const add = (
    key: string,
    visitors: number,
    pageViews: number,
    normalized = false,
  ) => {
    const cur = acc.get(key) ?? { visitors: 0, pageViews: 0, normalized: false }
    cur.visitors += visitors
    cur.pageViews += pageViews
    cur.normalized ||= normalized
    acc.set(key, cur)
  }

  for (const day of days) {
    for (const suspect of trust === 'all' ? [false, true] : [false]) {
      const b = suspect ? day.suspect : day.verified
      if (b.visitors === 0) continue
      if (dimension === 'page') {
        const templates = suspect ? SUSPECT_PAGES : PAGES
        templates.forEach((t, i) => {
          const rng = rngFor(siteKey, day.date, suspect ? 's' : 'v', 'page', i)
          const raw = t.raw(rng, {
            account: () => fakeStrkey(rng, 'G'),
            contract: () => fakeStrkey(rng, 'C'),
            hash: () => fakeHash(rng),
            int: () => 1 + Math.floor(rng() * 4000),
          })
          // The same rules the ingest applies before storage.
          const path = normalizePath(raw)
          const visitors = b.visitors * t.w * (0.85 + 0.3 * rng())
          add(
            path,
            visitors,
            visitors * (b.pageViews / b.visitors) * 0.42,
            path !== raw.split('?')[0],
          )
        })
      } else {
        const dist = distribution(dimension, suspect)
        const sum = dist.reduce((a, x) => a + x.w, 0)
        for (const row of dist) {
          const noise =
            0.85 +
            0.3 *
              randFor(
                siteKey,
                day.date,
                suspect ? 's' : 'v',
                dimension,
                row.key,
              )
          const share = (row.w / sum) * noise
          add(row.key, b.visitors * share, b.pageViews * share)
        }
      }
    }
  }

  return [...acc.entries()]
    .map(([key, v]) => ({
      key,
      visitors: Math.round(v.visitors),
      pageViews: Math.round(v.pageViews),
      ...(v.normalized ? { normalized: true } : {}),
    }))
    .sort((a, b) => b.visitors - a.visitors)
    .slice(0, limit)
}

// ---------- custom events ----------

export function customEvents(
  siteKey: string,
  days: DayStats[],
  range: DateRange,
  trust: TrustFilter,
  now: Date,
): CustomEventRow[] {
  const n = dayCount(range)
  const rows = EVENTS.map((e) => {
    const trend = days.map((d) => {
      const base =
        trust === 'all'
          ? d.verified.visitors + d.suspect.visitors * 0.3
          : d.verified.visitors
      return Math.round(
        base * e.rate * (0.8 + 0.4 * randFor(siteKey, d.date, 'ev', e.name)),
      )
    })
    const count = trend.reduce((a, x) => a + x, 0)
    const lastIdx = trend.map((c) => c > 0).lastIndexOf(true)
    const lastDate = days[lastIdx]?.date ?? range.to
    const rng = rngFor(siteKey, lastDate, 'evtime', e.name)
    let minuteOfDay = Math.floor(rng() * 1440)
    // Never report an event from the future.
    if (lastDate === now.toISOString().slice(0, 10)) {
      minuteOfDay = Math.min(
        minuteOfDay,
        now.getUTCHours() * 60 + now.getUTCMinutes(),
      )
    }
    const hh = String(Math.floor(minuteOfDay / 60)).padStart(2, '0')
    const mm = String(minuteOfDay % 60).padStart(2, '0')
    return {
      name: e.name,
      count,
      uniqueVisitors: Math.round(count * 0.72),
      sharePct: 0,
      trend: n === 1 ? [count] : trend,
      lastSeen: `${lastDate}T${hh}:${mm}:00.000Z`,
    }
  })
  const total = rows.reduce((a, r) => a + r.count, 0)
  return rows
    .map((r) => ({ ...r, sharePct: total ? (r.count / total) * 100 : 0 }))
    .sort((a, b) => b.count - a.count)
}

/** Events stored for a site up to `today`: every page view, verified and suspect. */
export function storedEventCount(
  siteKey: string,
  profile: SiteProfile,
  today: string,
): number {
  let total = 0
  for (const date of eachDay({ from: profile.startDate, to: today })) {
    const d = dayStats(siteKey, profile, date)
    total += d.verified.pageViews + d.suspect.pageViews
  }
  return total
}
