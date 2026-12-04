import { addDays, fromIsoDate, toIsoDate } from './date-range'

/** All dates are YYYY-MM-DD strings in UTC, like the rest of the app. */

export interface CalendarCell {
  iso: string
  day: number
  inMonth: boolean
}

/** Monday-first grid of full weeks covering a month. `month0` is 0 for January. */
export function monthCells(year: number, month0: number): CalendarCell[] {
  const lead = (new Date(Date.UTC(year, month0, 1)).getUTCDay() + 6) % 7
  const days = new Date(Date.UTC(year, month0 + 1, 0)).getUTCDate()
  const total = Math.ceil((lead + days) / 7) * 7
  const cells: CalendarCell[] = []
  for (let k = 0; k < total; k++) {
    const d = new Date(Date.UTC(year, month0, k - lead + 1))
    cells.push({
      iso: toIsoDate(d),
      day: d.getUTCDate(),
      inMonth: d.getUTCMonth() === month0,
    })
  }
  return cells
}

export function addMonths(
  year: number,
  month0: number,
  delta: number,
): { year: number; month0: number } {
  const d = new Date(Date.UTC(year, month0 + delta, 1))
  return { year: d.getUTCFullYear(), month0: d.getUTCMonth() }
}

export function monthOf(iso: string): { year: number; month0: number } {
  const d = fromIsoDate(iso)
  return { year: d.getUTCFullYear(), month0: d.getUTCMonth() }
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]
export const monthLabel = (year: number, month0: number): string =>
  `${MONTH_NAMES[month0]} ${year}`

/** Selection state of a two-click range picker. `stage` is what the next click sets. */
export interface RangeSelection {
  from: string
  to: string | null
  /** 0: next click picks the start. 1: next click picks the end. */
  stage: 0 | 1
}

/**
 * First click sets the start (and waits for an end). The second click sets the
 * end; if it is before the start the two swap. Clicking before the start while
 * no end is chosen restarts from that day.
 */
export function pickDate(sel: RangeSelection, iso: string): RangeSelection {
  if (sel.stage === 0 || (sel.to === null && iso < sel.from))
    return { from: iso, to: null, stage: 1 }
  if (iso < sel.from) return { from: iso, to: sel.from, stage: 0 }
  return { from: sel.from, to: iso, stage: 0 }
}

/** A single click and then Done means a one-day range. */
export function finishSelection(sel: RangeSelection): {
  from: string
  to: string
} {
  return { from: sel.from, to: sel.to ?? sel.from }
}

export function selectedDays(sel: RangeSelection): number | null {
  if (sel.to === null) return null
  return (
    Math.round(
      (fromIsoDate(sel.to).getTime() - fromIsoDate(sel.from).getTime()) /
        86_400_000,
    ) + 1
  )
}

export interface RangePreset {
  id: string
  label: string
  from: string
  to: string
}

export function rangePresets(today: string): RangePreset[] {
  const { year, month0 } = monthOf(today)
  const prev = addMonths(year, month0, -1)
  const firstOfMonth = toIsoDate(new Date(Date.UTC(year, month0, 1)))
  return [
    { id: '7d', label: 'Last 7 days', from: addDays(today, -6), to: today },
    { id: '30d', label: 'Last 30 days', from: addDays(today, -29), to: today },
    { id: '90d', label: 'Last 90 days', from: addDays(today, -89), to: today },
    { id: 'this-month', label: 'This month', from: firstOfMonth, to: today },
    {
      id: 'last-month',
      label: 'Last month',
      from: toIsoDate(new Date(Date.UTC(prev.year, prev.month0, 1))),
      to: toIsoDate(new Date(Date.UTC(year, month0, 0))),
    },
    { id: 'this-year', label: 'This year', from: `${year}-01-01`, to: today },
  ]
}

/** Next focus target for arrow keys in the day grid, never past `today`. */
export function moveFocus(
  iso: string,
  key: string,
  today: string,
): string | null {
  let next: string | null = null
  switch (key) {
    case 'ArrowLeft':
      next = addDays(iso, -1)
      break
    case 'ArrowRight':
      next = addDays(iso, 1)
      break
    case 'ArrowUp':
      next = addDays(iso, -7)
      break
    case 'ArrowDown':
      next = addDays(iso, 7)
      break
    case 'PageUp': {
      const m = addMonths(
        ...(Object.values(monthOf(iso)) as [number, number]),
        -1,
      )
      next = clampToMonth(iso, m.year, m.month0)
      break
    }
    case 'PageDown': {
      const m = addMonths(
        ...(Object.values(monthOf(iso)) as [number, number]),
        1,
      )
      next = clampToMonth(iso, m.year, m.month0)
      break
    }
    default:
      return null
  }
  return next > today ? today : next
}

function clampToMonth(iso: string, year: number, month0: number): string {
  const day = fromIsoDate(iso).getUTCDate()
  const last = new Date(Date.UTC(year, month0 + 1, 0)).getUTCDate()
  return toIsoDate(new Date(Date.UTC(year, month0, Math.min(day, last))))
}
