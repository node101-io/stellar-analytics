const nf = new Intl.NumberFormat('en-US')

export function formatNumber(value: number): string {
  return nf.format(Math.round(value))
}

/** Compact form for tight spaces: 1,234 -> 1.2K. */
export function formatCompact(value: number): string {
  if (Math.abs(value) < 1000) return formatNumber(value)
  return new Intl.NumberFormat('en-US', {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(value)
}

/** `value` is a percentage already (12.4 means 12.4%). */
export function formatPercent(value: number, digits = 1): string {
  return `${value.toFixed(digits)}%`
}

export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds))
  const m = Math.floor(s / 60)
  const r = s % 60
  return `${m}m ${r < 10 ? '0' : ''}${r}s`
}

export type MetricFormat = 'number' | 'percent' | 'duration' | 'decimal'

export function formatMetric(value: number, format: MetricFormat): string {
  if (format === 'percent') return formatPercent(value)
  if (format === 'duration') return formatDuration(value)
  if (format === 'decimal') return value.toFixed(2)
  return formatNumber(value)
}

const dateFmt = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
})

/** YYYY-MM-DD or ISO datetime to "12 Jan 2026" (UTC). */
export function formatDate(iso: string): string {
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00.000Z` : iso)
  return Number.isNaN(d.getTime()) ? iso : dateFmt.format(d)
}

const timeFmt = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'UTC',
})

/** ISO datetime to "HH:MM" (UTC). */
export function formatTime(iso: string): string {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? iso : timeFmt.format(d)
}

/**
 * "Just now", "12 min ago", "3 h ago", "Yesterday", "28 Nov". Compares UTC
 * calendar days so it reads the same in every time zone.
 */
export function formatLastSeen(iso: string, now: Date): string {
  const t = new Date(iso).getTime()
  if (Number.isNaN(t)) return iso
  const diffMin = Math.floor((now.getTime() - t) / 60_000)
  if (diffMin < 1) return 'Just now'
  if (diffMin < 60) return `${diffMin} min ago`
  const day = (ms: number) => Math.floor(ms / 86_400_000)
  const days = day(now.getTime()) - day(t)
  if (days === 0) return `${Math.floor(diffMin / 60)} h ago`
  if (days === 1) return 'Yesterday'
  return shortDay(new Date(t))
}

const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
]
function shortDay(d: Date): string {
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`
}

/** "1.2M events", "486k events", "42 events" (stored-data size in the erasure menu). */
export function formatEventCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M events`
  if (n >= 1_000) return `${Math.round(n / 1_000)}k events`
  return `${n} ${n === 1 ? 'event' : 'events'}`
}
