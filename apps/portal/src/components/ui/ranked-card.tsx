import { useId, useMemo, useState } from 'react'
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

/** Room around a label inside its bar: padding and the flag swatch. */
const BAR_PADDING_PX = 24
const BAR_FLAG_PX = 30
/** The shared minimum never takes more than this share of the row. */
const BAR_FLOOR_MAX = '55%'

/**
 * One bar length rule for the whole card: every bar is at least wide enough for
 * the card's longest label, and grows from there up to the full row in
 * proportion to its value. Equal values always get equal bars, text never
 * crosses a bar's edge, and the bar of the top row still fills the row. A badge
 * ("normalized") sits after the bar, outside it, so it never squeezes the label.
 */
export function barWidth(
  pct: number,
  rows: readonly RankedRow[],
): { floor: string; width: string } {
  const longest = Math.max(1, ...rows.map((r) => r.label.length))
  const extra = BAR_PADDING_PX + (rows.some((r) => r.flag) ? BAR_FLAG_PX : 0)
  const floor = `min(calc(${longest}ch + ${extra}px), ${BAR_FLOOR_MAX})`
  const share = Math.min(100, Math.max(0, pct)) / 100
  return { floor, width: `calc(${floor} + (100% - ${floor}) * ${share})` }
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
                    <div className="flex h-[38px] min-w-0 items-center gap-2">
                      {/* The bar is the label group's background (see barWidth). */}
                      <div
                        className="relative flex h-full min-w-0 items-center gap-2.5 px-3"
                        style={{ width: barWidth(r.pct, source ?? []).width }}
                      >
                        {/* The bar grows from the left when the row appears. */}
                        <span
                          aria-hidden
                          className="absolute inset-0 origin-left animate-bar-grow rounded-[9px] bg-data-bar"
                          style={{
                            animationDelay: `${Math.min(i, 8) * 45}ms`,
                          }}
                        />
                        {r.flag ? (
                          <span
                            aria-hidden
                            className="relative h-3.5 w-5 flex-none rounded-[3px] border border-brown/20"
                            style={{ background: r.flag }}
                          />
                        ) : null}
                        <span
                          className={cn(
                            'relative min-w-0 truncate text-sm',
                            mono && 'font-mono',
                          )}
                          title={r.label}
                        >
                          {mono ? <PlaceholderText text={r.label} /> : r.label}
                        </span>
                      </div>
                      {r.badge ? (
                        <Pill variant="sky" className="flex-none">
                          {r.badge}
                        </Pill>
                      ) : null}
                    </div>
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
