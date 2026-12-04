/** Relative change in percent. Null when there is nothing to compare against. */
export function percentChange(
  current: number,
  previous: number | null | undefined,
): number | null {
  if (previous == null || previous === 0) return null
  return ((current - previous) / previous) * 100
}

/** Change in percentage points (for rates such as bounce rate). */
export function pointsChange(
  current: number,
  previous: number | null | undefined,
): number | null {
  return previous == null ? null : current - previous
}

/** Indexes of at most `max` evenly spaced items, always including first and last. */
export function evenTickIndexes(count: number, max = 7): number[] {
  if (count <= 0) return []
  if (count <= max) return Array.from({ length: count }, (_, i) => i)
  const out = new Set<number>()
  for (let i = 0; i < max; i++)
    out.add(Math.round((i * (count - 1)) / (max - 1)))
  return [...out].sort((a, b) => a - b)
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

/** "2026-11-28" to "28 Nov". */
export function shortDate(iso: string): string {
  const [, m, d] = iso.split('-')
  const month = MONTHS[Number(m) - 1]
  return month && d ? `${Number(d)} ${month}` : iso
}
