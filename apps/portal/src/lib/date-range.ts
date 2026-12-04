export type RangePreset = 'today' | '7d' | '30d' | '90d' | 'custom'

export interface DateRange {
  /** Inclusive, YYYY-MM-DD (UTC). */
  from: string
  to: string
}

export interface DateRangeValue extends DateRange {
  preset: RangePreset
}

export const PRESET_LABELS: Record<RangePreset, string> = {
  today: 'Today',
  '7d': 'Last 7 days',
  '30d': 'Last 30 days',
  '90d': 'Last 3 months',
  custom: 'Custom range',
}

const DAY_MS = 86_400_000

export function toIsoDate(d: Date): string {
  return d.toISOString().slice(0, 10)
}

export function fromIsoDate(s: string): Date {
  return new Date(`${s}T00:00:00.000Z`)
}

export function addDays(iso: string, days: number): string {
  return toIsoDate(new Date(fromIsoDate(iso).getTime() + days * DAY_MS))
}

/** Number of days in the inclusive range. */
export function dayCount(range: DateRange): number {
  return (
    Math.round(
      (fromIsoDate(range.to).getTime() - fromIsoDate(range.from).getTime()) /
        DAY_MS,
    ) + 1
  )
}

export function eachDay(range: DateRange): string[] {
  const out: string[] = []
  for (let i = 0; i < dayCount(range); i++) out.push(addDays(range.from, i))
  return out
}

const PRESET_DAYS: Record<Exclude<RangePreset, 'custom'>, number> = {
  today: 1,
  '7d': 7,
  '30d': 30,
  '90d': 90,
}

export function resolvePreset(
  preset: Exclude<RangePreset, 'custom'>,
  today: string,
): DateRangeValue {
  return {
    preset,
    from: addDays(today, -(PRESET_DAYS[preset] - 1)),
    to: today,
  }
}

/** The range of equal length that ends the day before `range` starts. */
export function previousRange(range: DateRange): DateRange {
  const n = dayCount(range)
  return { from: addDays(range.from, -n), to: addDays(range.from, -1) }
}

export function rangeLabel(value: DateRangeValue): string {
  if (value.preset !== 'custom') return PRESET_LABELS[value.preset]
  return `${value.from} to ${value.to}`
}

/** Text for "vs previous ..." under a metric. */
export function comparisonLabel(value: DateRangeValue): string {
  switch (value.preset) {
    case 'today':
      return 'vs yesterday'
    case '7d':
      return 'vs previous 7 days'
    case '30d':
      return 'vs previous 30 days'
    case '90d':
      return 'vs previous 3 months'
    default:
      return `vs previous ${dayCount(value)} days`
  }
}

export function isValidRange(range: DateRange, today: string): boolean {
  return range.from <= range.to && range.to <= today
}

/** Today in UTC as YYYY-MM-DD. */
export function todayUtc(now: Date = new Date()): string {
  return toIsoDate(now)
}
