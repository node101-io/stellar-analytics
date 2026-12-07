import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { cn } from '#/lib/cn'
import { downloadCsv, toCsv } from '#/lib/csv'
import { IconButton } from './button'
import { Card } from './card'
import { PlaceholderText } from './placeholder-text'
import { Pill } from './pill'
import { Segmented } from './segmented'
import { InfoTip } from './tooltip'

export interface RankedRow {
  label: string
  /** Pre-formatted value shown on the right. */
  value: string
  /** Bar length, 0..100. */
  pct: number
  /** Optional CSS colour for a flag swatch (countries). */
  flag?: string
  badge?: string
}

export interface RankedTab {
  id: string
  label: string
  rows: RankedRow[]
}

const LABEL_PAD_PX = 12
const LABEL_GAP_PX = 8
/** A bar never shrinks below this, so a tiny value is a small bar, not a hairline. */
const MIN_BAR_PX = 8

export type LabelPlace = 'inside' | 'outside'

/**
 * Bars are plain proportional: width = value / top value of the row. A label
 * that fits inside its bar stays there; one that would spill over the bar's edge
 * is written beside the bar instead, so text never straddles an edge. If it fits
 * in neither place it goes where there is more room and is cut with an ellipsis.
 */
export function placeLabel(m: {
  rowWidth: number
  barWidth: number
  labelWidth: number
}): LabelPlace {
  const inside = m.barWidth - 2 * LABEL_PAD_PX
  if (m.labelWidth <= inside) return 'inside'
  const outside = m.rowWidth - m.barWidth - LABEL_GAP_PX
  return outside > inside ? 'outside' : 'inside'
}

/**
 * Where the label goes, and whether the "normalized" badge still fits next to
 * it. The path matters more than the badge (the placeholder in the path already
 * says what was replaced), so when both do not fit the badge is hidden and the
 * label keeps its full text.
 */
export function layoutLabel(m: {
  rowWidth: number
  barWidth: number
  /** Flag and text, without the badge. */
  labelWidth: number
  /** 0 when the row has no badge. */
  badgeWidth: number
}): { place: LabelPlace; showBadge: boolean } {
  const withBadge = m.badgeWidth > 0 ? m.labelWidth + 10 + m.badgeWidth : 0
  const place = placeLabel({ ...m, labelWidth: withBadge || m.labelWidth })
  const room =
    place === 'inside'
      ? m.barWidth - 2 * LABEL_PAD_PX
      : m.rowWidth - m.barWidth - LABEL_GAP_PX
  return { place, showBadge: m.badgeWidth > 0 && withBadge <= room }
}

function BarRow({
  row,
  index,
  mono,
}: {
  row: RankedRow
  index: number
  mono: boolean | undefined
}) {
  const rowRef = useRef<HTMLDivElement>(null)
  const groupRef = useRef<HTMLDivElement>(null)
  const [layout, setLayout] = useState<{
    place: LabelPlace
    showBadge: boolean
  }>({ place: 'inside', showBadge: true })
  const { place, showBadge } = layout
  const barCss = `max(${row.pct}%, ${MIN_BAR_PX}px)`

  // Measured before paint, and again whenever the row is resized.
  useLayoutEffect(() => {
    const rowEl = rowRef.current
    const group = groupRef.current
    if (!rowEl || !group) return undefined
    const measure = () => {
      const rowWidth = rowEl.clientWidth
      let labelWidth = 0
      let badgeWidth = 0
      let gaps = 0
      for (const el of Array.from(group.children)) {
        if (!(el instanceof HTMLElement)) continue
        if (el.dataset.badge !== undefined) {
          badgeWidth = el.getBoundingClientRect().width
        } else {
          // A truncated label reports its full width through scrollWidth.
          labelWidth +=
            el.dataset.label !== undefined
              ? el.scrollWidth
              : el.getBoundingClientRect().width
          gaps += 1
        }
      }
      labelWidth += Math.max(0, gaps - 1) * 10
      const next = layoutLabel({
        rowWidth,
        barWidth: Math.max((rowWidth * row.pct) / 100, MIN_BAR_PX),
        labelWidth,
        badgeWidth,
      })
      setLayout((cur) =>
        cur.place === next.place && cur.showBadge === next.showBadge
          ? cur
          : next,
      )
    }
    measure()
    const observer =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    observer?.observe(rowEl)
    return () => observer?.disconnect()
  }, [row.label, row.pct, row.flag, row.badge, mono])

  return (
    <div ref={rowRef} className="relative flex h-[38px] min-w-0 items-center">
      {/* The bar grows from the left when the row appears. */}
      <span
        aria-hidden
        className="absolute inset-y-0 left-0 origin-left animate-bar-grow rounded-[9px] bg-data-bar"
        style={{
          width: barCss,
          animationDelay: `${Math.min(index, 8) * 45}ms`,
        }}
      />
      <div
        ref={groupRef}
        className="relative flex min-w-0 items-center gap-2.5"
        style={{
          marginLeft:
            place === 'outside'
              ? `calc(${barCss} + ${LABEL_GAP_PX}px)`
              : `${LABEL_PAD_PX}px`,
        }}
      >
        {row.flag ? (
          <span
            aria-hidden
            className="h-3.5 w-5 flex-none rounded-[3px] border border-brown/20"
            style={{ background: row.flag }}
          />
        ) : null}
        <span
          data-label=""
          className={cn('min-w-0 truncate text-sm', mono && 'font-mono')}
          title={row.badge ? `${row.label} (${row.badge})` : row.label}
        >
          {mono ? <PlaceholderText text={row.label} /> : row.label}
        </span>
        {row.badge ? (
          // Kept in the DOM when hidden so its width can still be measured.
          <Pill
            variant="sky"
            data-badge=""
            aria-hidden={showBadge ? undefined : true}
            className={cn('flex-none', !showBadge && 'invisible absolute')}
          >
            {row.badge}
          </Pill>
        ) : null}
      </div>
    </div>
  )
}

interface RankedCardProps {
  title: string
  tip: string
  col1: string
  col2: string
  rows?: RankedRow[]
  tabs?: RankedTab[]
  /** Treat labels as paths (mono font, placeholders highlighted). */
  mono?: boolean
  emptyText?: string
}

/** Titled leaderboard with search, CSV export and optional tabs. */
export function RankedCard({
  title,
  tip,
  col1,
  col2,
  rows,
  tabs,
  mono,
  emptyText = 'No data in this range.',
}: RankedCardProps) {
  const [tab, setTab] = useState(tabs?.[0]?.id ?? '')
  const [query, setQuery] = useState('')
  const [searching, setSearching] = useState(false)
  const searchId = useId()

  const source = tabs ? (tabs.find((t) => t.id === tab) ?? tabs[0])?.rows : rows
  const visible = useMemo(() => {
    const all = source ?? []
    const q = query.trim().toLowerCase()
    return q ? all.filter((r) => r.label.toLowerCase().includes(q)) : all
  }, [source, query])

  return (
    <Card className="flex min-w-0 flex-col gap-3.5 px-6 pt-[22px] pb-3">
      <header className="flex items-center gap-2">
        <h3 className="text-base font-medium">{title}</h3>
        <InfoTip text={tip} />
        <span className="ml-auto flex gap-0.5">
          <IconButton
            icon="search"
            label={`Search ${title}`}
            aria-expanded={searching}
            onClick={() => {
              setSearching((s) => !s)
              setQuery('')
            }}
          />
          <IconButton
            icon="download"
            label={`Export ${title} as CSV`}
            onClick={() =>
              downloadCsv(
                `${title.toLowerCase().replace(/\s+/g, '-')}.csv`,
                toCsv(
                  [col1, col2],
                  visible.map((r) => [r.label, r.value]),
                ),
              )
            }
          />
        </span>
      </header>

      {tabs ? (
        <Segmented
          label={`${title} view`}
          value={tab}
          onChange={setTab}
          options={tabs.map((t) => ({ value: t.id, label: t.label }))}
          className="self-start"
        />
      ) : null}

      {searching ? (
        <div>
          <label htmlFor={searchId} className="sr-only-clip">
            Filter {title}
          </label>
          <input
            id={searchId}
            type="search"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Filter ${title.toLowerCase()}`}
            className="h-9 w-full rounded-sm border border-input-border bg-white px-3 text-sm"
          />
        </div>
      ) : null}

      <div
        role="region"
        tabIndex={0}
        aria-label={`${title} table`}
        className="-mx-2 max-h-[340px] overflow-auto px-2"
      >
        {visible.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-strong">
            {emptyText}
          </p>
        ) : (
          <table className="w-full border-separate border-spacing-y-[3px] text-sm">
            <thead>
              <tr>
                <th
                  scope="col"
                  className="sticky top-0 z-[2] w-7 bg-white py-2.5 text-left text-[11px] font-medium tracking-[0.1em] text-muted-strong uppercase"
                >
                  #
                </th>
                <th
                  scope="col"
                  className="sticky top-0 z-[2] bg-white py-2.5 pl-3 text-left text-[11px] font-medium tracking-[0.1em] text-muted-strong uppercase"
                >
                  {col1}
                </th>
                <th
                  scope="col"
                  className="sticky top-0 z-[2] bg-white py-2.5 text-right text-[11px] font-medium tracking-[0.1em] text-muted-strong uppercase"
                >
                  {col2}
                </th>
              </tr>
            </thead>
            <tbody key={tab}>
              {visible.map((r, i) => (
                <tr key={r.label}>
                  <td className="num w-7 p-0 text-[13px] text-muted">
                    {i + 1}
                  </td>
                  <td className="p-0">
                    <BarRow row={r} index={i} mono={mono} />
                  </td>
                  <td className="num py-0 pl-3 text-right text-sm font-medium whitespace-nowrap">
                    {r.value}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </Card>
  )
}
