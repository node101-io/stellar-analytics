import type {
  BreakdownDimension,
  BreakdownRow,
  CustomEventRow,
  MetricValues,
  StatsSummary,
  TimeseriesPoint,
  TrustFilter,
} from '@n101/schemas'
import type { StoredEvent } from './storage.ts'

/**
 * Dashboard numbers computed from stored events. Same definitions as the
 * phase 1 mock (docs/DECISIONS.md D-013, D-024):
 *
 * - Visitors are exact per day (the daily key). Over a range the tile shows the
 *   average of the daily counts; breakdowns add the per-day counts.
 * - A visit is a run of events by one visitor key with no gap over 30 minutes.
 *   A visit across midnight UTC counts twice, because the key changes.
 * - Bounce: a visit with one page view and no custom event.
 * - Duration: last minus first event of a visit; single-event visits count 0.
 */

const DAY_MS = 86_400_000
const VISIT_GAP_MS = 30 * 60_000

export interface DateRange {
  from: string
  to: string
}

export const dayStartMs = (iso: string): number =>
  new Date(`${iso}T00:00:00.000Z`).getTime()

export const isoDay = (ms: number): string =>
  new Date(ms).toISOString().slice(0, 10)

export const addDays = (iso: string, n: number): string =>
  isoDay(dayStartMs(iso) + n * DAY_MS)

export function eachDay(range: DateRange): string[] {
  const out: string[] = []
  for (let d = range.from; d <= range.to; d = addDays(d, 1)) out.push(d)
  return out
}

/** Equal-length range that ends the day before `range` starts. */
export function previousRange(range: DateRange): DateRange {
  const n = eachDay(range).length
  return { from: addDays(range.from, -n), to: addDays(range.from, -1) }
}

/** The [from, to) millisecond window for an inclusive day range. */
export const windowMs = (range: DateRange): [number, number] => [
  dayStartMs(range.from),
  dayStartMs(range.to) + DAY_MS,
]

interface Bucket {
  pageViews: number
  visitors: number
  visits: number
  bouncedVisits: number
  sessionSeconds: number
}

const EMPTY: Bucket = {
  pageViews: 0,
  visitors: 0,
  visits: 0,
  bouncedVisits: 0,
  sessionSeconds: 0,
}

function bucket(events: StoredEvent[]): Bucket {
  if (events.length === 0) return EMPTY
  const byVisitor = new Map<string, StoredEvent[]>()
  let pageViews = 0
  for (const e of events) {
    if (e.type === 'pageview') pageViews += 1
    const list = byVisitor.get(e.visitorKey)
    if (list) list.push(e)
    else byVisitor.set(e.visitorKey, [e])
  }
  let visits = 0
  let bounced = 0
  let seconds = 0
  for (const list of byVisitor.values()) {
    list.sort((a, b) => a.ts - b.ts)
    let start = 0
    for (let i = 1; i <= list.length; i++) {
      const gap =
        i < list.length ? (list[i]?.ts ?? 0) - (list[i - 1]?.ts ?? 0) : Infinity
      if (gap <= VISIT_GAP_MS) continue
      const visit = list.slice(start, i)
      visits += 1
      const views = visit.filter((e) => e.type === 'pageview').length
      if (views === 1 && visit.length === 1) bounced += 1
      seconds += ((visit.at(-1)?.ts ?? 0) - (visit[0]?.ts ?? 0)) / 1000
      start = i
    }
  }
  return {
    pageViews,
    visitors: byVisitor.size,
    visits,
    bouncedVisits: bounced,
    sessionSeconds: seconds,
  }
}

export interface DayStats {
  date: string
  verified: Bucket
  suspect: Bucket
  /** Verified and suspect together, visitors de-duplicated within the day. */
  all: Bucket
}

/** One entry per day of the range, zeros where nothing happened. */
export function dayStats(events: StoredEvent[], range: DateRange): DayStats[] {
  const byDay = new Map<string, StoredEvent[]>()
  for (const e of events) {
    const d = isoDay(e.ts)
    const list = byDay.get(d)
    if (list) list.push(e)
    else byDay.set(d, [e])
  }
  return eachDay(range).map((date) => {
    const all = byDay.get(date) ?? []
    return {
      date,
      verified: bucket(all.filter((e) => e.trust === 'verified')),
      suspect: bucket(all.filter((e) => e.trust === 'suspect')),
      all: bucket(all),
    }
  })
}

const pick = (d: DayStats, trust: TrustFilter): Bucket =>
  trust === 'all' ? d.all : d.verified

export function aggregate(days: DayStats[], trust: TrustFilter): MetricValues {
  const t = { ...EMPTY }
  for (const d of days) {
    const b = pick(d, trust)
    t.pageViews += b.pageViews
    t.visitors += b.visitors
    t.visits += b.visits
    t.bouncedVisits += b.bouncedVisits
    t.sessionSeconds += b.sessionSeconds
  }
  return {
    pageViews: t.pageViews,
    uniqueVisitors: Math.round(t.visitors / Math.max(1, days.length)),
    visits: t.visits,
    bounceRate: t.visits ? (t.bouncedVisits / t.visits) * 100 : 0,
    avgSessionSeconds: t.visits ? t.sessionSeconds / t.visits : 0,
  }
}

export function summary(
  days: DayStats[],
  previous: DayStats[],
  trust: TrustFilter,
): StatsSummary {
  let suspect = 0
  let verified = 0
  for (const d of days) {
    suspect += d.suspect.pageViews
    verified += d.verified.pageViews
  }
  const total = suspect + verified
  return {
    current: aggregate(days, trust),
    previous: previous.some((d) => d.verified.pageViews > 0)
      ? aggregate(previous, trust)
      : null,
    uniqueVisitorsMode: days.length === 1 ? 'daily' : 'avg-daily',
    suspect: {
      pageViews: suspect,
      verifiedPageViews: verified,
      sharePct: total ? (suspect / total) * 100 : 0,
    },
  }
}

export function timeseries(days: DayStats[]): TimeseriesPoint[] {
  return days.map((d) => ({
    date: d.date,
    pageViews: d.verified.pageViews,
    suspectPageViews: d.suspect.pageViews,
    uniqueVisitors: d.verified.visitors,
    visits: d.verified.visits,
    bounceRate: d.verified.visits
      ? (d.verified.bouncedVisits / d.verified.visits) * 100
      : 0,
    avgSessionSeconds: d.verified.visits
      ? d.verified.sessionSeconds / d.verified.visits
      : 0,
  }))
}

const inTrust = (e: StoredEvent, trust: TrustFilter) =>
  trust === 'all' || e.trust === 'verified'

function dimensionKey(e: StoredEvent, dim: BreakdownDimension): string | null {
  switch (dim) {
    case 'page':
      return e.path
    case 'referrer':
      return e.referrerDomain ?? 'Direct'
    case 'country':
      return e.country
    case 'browser':
      return e.browser
    case 'os':
      return e.os
    case 'device':
      return e.device
  }
}

/** Visitors are counted per day and summed over the range (docs/PRIVACY.md). */
export function breakdown(
  events: StoredEvent[],
  dimension: BreakdownDimension,
  trust: TrustFilter,
  limit = 10,
): BreakdownRow[] {
  const rows = new Map<
    string,
    { pageViews: number; days: Map<string, Set<string>> }
  >()
  for (const e of events) {
    if (e.type !== 'pageview' || !inTrust(e, trust)) continue
    const key = dimensionKey(e, dimension)
    if (key === null) continue
    let row = rows.get(key)
    if (!row) {
      row = { pageViews: 0, days: new Map() }
      rows.set(key, row)
    }
    row.pageViews += 1
    const day = isoDay(e.ts)
    const set = row.days.get(day)
    if (set) set.add(e.visitorKey)
    else row.days.set(day, new Set([e.visitorKey]))
  }
  return [...rows.entries()]
    .map(([key, r]) => ({
      key,
      visitors: [...r.days.values()].reduce((n, s) => n + s.size, 0),
      pageViews: r.pageViews,
      ...(dimension === 'page' && /\{[a-z]+\}/.test(key)
        ? { normalized: true }
        : {}),
    }))
    .sort(
      (a, b) =>
        b.visitors - a.visitors ||
        b.pageViews - a.pageViews ||
        a.key.localeCompare(b.key),
    )
    .slice(0, limit)
}

export function customEvents(
  events: StoredEvent[],
  range: DateRange,
  trust: TrustFilter,
): CustomEventRow[] {
  const days = eachDay(range)
  const byName = new Map<
    string,
    { trend: number[]; perDay: Map<string, Set<string>>; last: number }
  >()
  for (const e of events) {
    if (e.type !== 'event' || e.eventName === null || !inTrust(e, trust))
      continue
    let row = byName.get(e.eventName)
    if (!row) {
      row = { trend: days.map(() => 0), perDay: new Map(), last: 0 }
      byName.set(e.eventName, row)
    }
    const day = isoDay(e.ts)
    const i = days.indexOf(day)
    if (i >= 0) row.trend[i] = (row.trend[i] ?? 0) + 1
    const set = row.perDay.get(day)
    if (set) set.add(e.visitorKey)
    else row.perDay.set(day, new Set([e.visitorKey]))
    row.last = Math.max(row.last, e.ts)
  }
  const rows = [...byName.entries()].map(([name, r]) => ({
    name,
    count: r.trend.reduce((a, b) => a + b, 0),
    uniqueVisitors: [...r.perDay.values()].reduce((n, s) => n + s.size, 0),
    trend: r.trend,
    lastSeen: new Date(r.last).toISOString(),
  }))
  const total = rows.reduce((a, r) => a + r.count, 0)
  return rows
    .map((r) => ({ ...r, sharePct: total ? (r.count / total) * 100 : 0 }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
}
