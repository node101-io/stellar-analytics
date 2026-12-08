import * as Popover from '@radix-ui/react-popover'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { RangeSelection } from '#/lib/calendar'
import {
  addMonths,
  finishSelection,
  monthCells,
  monthLabel,
  monthOf,
  moveFocus,
  pickDate,
  rangePresets,
  selectedDays,
} from '#/lib/calendar'
import { cn } from '#/lib/cn'
import { formatDate } from '#/lib/format'
import { Icon } from '../icons'
import { Button, IconButton } from './button'

interface DateRangeCalendarProps {
  /** Committed range, YYYY-MM-DD (UTC). */
  from: string
  to: string
  /** Latest selectable day. */
  today: string
  onChange: (range: { from: string; to: string }) => void
  /**
   * One compact row for toolbars: no visible "From"/"To" captions (they stay
   * as the buttons' accessible names) and the same 42px height as the other
   * toolbar controls.
   */
  compact?: boolean
}

const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']

/**
 * "From" and "To" buttons that open one calendar popover with quick ranges.
 * Two clicks pick a range (the second click may come before the first, the
 * ends then swap). Keyboard: arrows move by day and week, Page Up/Down by
 * month, Enter picks, Escape closes. Closing with only a start chosen makes
 * a one-day range.
 */
export function DateRangeCalendar({
  from,
  to,
  today,
  onChange,
  compact = false,
}: DateRangeCalendarProps) {
  const [open, setOpen] = useState(false)
  const [sel, setSel] = useState<RangeSelection>({ from, to, stage: 0 })
  const [view, setView] = useState(() => monthOf(to))
  const [focusIso, setFocusIso] = useState(from)
  const [focusTick, setFocusTick] = useState(0)
  const opener = useRef<HTMLButtonElement | null>(null)
  const grid = useRef<HTMLDivElement | null>(null)

  // While closed, follow the committed value.
  useEffect(() => {
    if (!open) setSel({ from, to, stage: 0 })
  }, [from, to, open])

  const cells = useMemo(() => monthCells(view.year, view.month0), [view])
  const todayMonth = monthOf(today)
  const nextDisabled =
    view.year > todayMonth.year ||
    (view.year === todayMonth.year && view.month0 >= todayMonth.month0)

  // Exactly one day button is in the tab order: the focused day, else the first usable day.
  const tabIso = cells.some((c) => c.iso === focusIso && c.iso <= today)
    ? focusIso
    : (cells.find((c) => c.inMonth && c.iso <= today)?.iso ?? '')

  // Move real focus after open and after arrow-key moves.
  useEffect(() => {
    if (!open || focusTick === 0) return
    const id = requestAnimationFrame(() => {
      grid.current
        ?.querySelector<HTMLButtonElement>(`[data-iso="${tabIso}"]`)
        ?.focus()
    })
    return () => cancelAnimationFrame(id)
  }, [open, focusTick, tabIso])

  function openAt(stage: 0 | 1, el: HTMLButtonElement) {
    if (open && sel.stage === stage) {
      close()
      return
    }
    opener.current = el
    const iso = stage === 1 ? to : from
    setSel({ from, to, stage })
    setView(monthOf(iso))
    setFocusIso(iso)
    setFocusTick((t) => t + 1)
    setOpen(true)
  }

  function close() {
    onChange(finishSelection(sel))
    setOpen(false)
  }

  function pick(iso: string) {
    const next = pickDate(sel, iso)
    setSel(next)
    setFocusIso(iso)
    if (next.to !== null) onChange({ from: next.from, to: next.to })
  }

  function onGridKey(e: React.KeyboardEvent, iso: string) {
    const next = moveFocus(iso, e.key, today)
    if (!next) return
    e.preventDefault()
    setFocusIso(next)
    const m = monthOf(next)
    if (m.year !== view.year || m.month0 !== view.month0) setView(m)
    setFocusTick((t) => t + 1)
  }

  const presets = useMemo(() => rangePresets(today), [today])
  const days = selectedDays(sel)
  const rows: Array<typeof cells> = []
  for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7))

  return (
    <Popover.Root
      open={open}
      onOpenChange={(o) => (o ? setOpen(true) : close())}
    >
      <Popover.Anchor asChild>
        <div
          className={cn(
            'flex flex-wrap gap-2.5',
            compact ? 'items-center' : 'items-end',
          )}
        >
          <DateButton
            compact={compact}
            label="From"
            expanded={open && sel.stage === 0}
            onClick={(el) => openAt(0, el)}
            text={formatDate(sel.from)}
          />
          <span
            aria-hidden
            className={cn(
              'flex items-center text-input-border',
              compact ? 'h-[42px]' : 'h-11',
            )}
          >
            <Icon name="arrowRight" size={16} />
          </span>
          <DateButton
            compact={compact}
            label="To"
            expanded={open && sel.stage === 1}
            onClick={(el) => openAt(1, el)}
            text={sel.to ? formatDate(sel.to) : 'Select end date'}
            muted={!sel.to}
          />
        </div>
      </Popover.Anchor>
      <Popover.Portal>
        <Popover.Content
          align="start"
          sideOffset={6}
          collisionPadding={12}
          aria-label="Choose a date range"
          onOpenAutoFocus={(e) => e.preventDefault()}
          onCloseAutoFocus={(e) => {
            e.preventDefault()
            opener.current?.focus()
          }}
          className="z-40 flex w-[500px] max-w-[calc(100vw-24px)] origin-[var(--radix-popover-content-transform-origin)] flex-col overflow-hidden rounded-[14px] border border-menu-border bg-white shadow-[0_1px_2px_rgba(43,20,8,0.06),0_16px_40px_rgba(43,20,8,0.14)] data-[state=closed]:animate-menu-out data-[state=open]:animate-menu-in sm:flex-row"
        >
          <div className="flex flex-none flex-row flex-wrap gap-0.5 border-b border-row-line p-2 sm:w-[152px] sm:flex-col sm:flex-nowrap sm:border-r sm:border-b-0">
            <span className="w-full px-2.5 pt-2 pb-1.5 text-[11px] font-medium tracking-[0.12em] text-muted uppercase">
              Quick ranges
            </span>
            {presets.map((p) => {
              const on = sel.from === p.from && sel.to === p.to
              return (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => {
                    setSel({ from: p.from, to: p.to, stage: 0 })
                    setView(monthOf(p.to))
                    setFocusIso(p.to)
                    onChange({ from: p.from, to: p.to })
                  }}
                  className={cn(
                    'min-h-9 cursor-pointer rounded-[9px] border-0 px-2.5 py-[7px] text-left text-[13.5px] transition-colors duration-100 hover:bg-[#f5f1ee]',
                    on
                      ? 'bg-neutral-bg font-semibold text-brown'
                      : 'bg-transparent text-ink',
                  )}
                >
                  {p.label}
                </button>
              )
            })}
          </div>

          <div className="min-w-0 flex-1 p-3.5">
            <div className="mb-1 flex items-center justify-between">
              <IconButton
                icon="chevronRight"
                label="Previous month"
                size={16}
                className="rotate-180"
                onClick={() => setView((v) => addMonths(v.year, v.month0, -1))}
              />
              <span
                aria-live="polite"
                className="text-sm font-semibold text-brown"
              >
                {monthLabel(view.year, view.month0)}
              </span>
              <IconButton
                icon="chevronRight"
                label="Next month"
                size={16}
                disabled={nextDisabled}
                className="disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-transparent"
                onClick={() => setView((v) => addMonths(v.year, v.month0, 1))}
              />
            </div>

            <div
              ref={grid}
              role="grid"
              aria-label={monthLabel(view.year, view.month0)}
              className="grid gap-y-0.5"
            >
              <div role="row" className="grid grid-cols-7">
                {WEEKDAYS.map((w) => (
                  <span
                    key={w}
                    role="columnheader"
                    className="h-7 text-center text-[11px] leading-7 font-medium tracking-[0.06em] text-muted uppercase"
                  >
                    {w}
                  </span>
                ))}
              </div>
              {rows.map((row) => (
                <div role="row" key={row[0]?.iso} className="grid grid-cols-7">
                  {row.map((c) => {
                    const isFrom = c.iso === sel.from
                    const isTo = sel.to !== null && c.iso === sel.to
                    const inRange =
                      sel.to !== null && c.iso > sel.from && c.iso < sel.to
                    const edge = isFrom || isTo
                    let bg = 'transparent'
                    if (sel.to !== null && sel.to !== sel.from) {
                      if (isFrom)
                        bg =
                          'linear-gradient(90deg,transparent 50%,var(--n101-data-card) 50%)'
                      else if (isTo)
                        bg =
                          'linear-gradient(90deg,var(--n101-data-card) 50%,transparent 50%)'
                      else if (inRange) bg = 'var(--n101-data-card)'
                    }
                    const disabled = c.iso > today
                    return (
                      <span
                        key={c.iso}
                        role="gridcell"
                        aria-selected={edge || inRange}
                        className="flex h-[38px] items-center justify-center"
                        style={{ background: bg }}
                      >
                        <button
                          type="button"
                          data-iso={c.iso}
                          aria-label={formatDate(c.iso)}
                          disabled={disabled}
                          tabIndex={c.iso === tabIso ? 0 : -1}
                          onClick={() => pick(c.iso)}
                          onKeyDown={(e) => onGridKey(e, c.iso)}
                          className={cn(
                            'num size-9 cursor-pointer rounded-[10px] border-0 p-0 text-[13.5px] transition-colors duration-100 disabled:cursor-not-allowed disabled:text-line',
                            edge
                              ? 'bg-brown font-semibold text-white hover:bg-brown'
                              : cn(
                                  'bg-transparent hover:bg-[#f1ece8]',
                                  c.inMonth ? 'text-ink' : 'text-muted',
                                ),
                            c.iso === today &&
                              !edge &&
                              'shadow-[inset_0_0_0_1px_var(--n101-input-border)]',
                          )}
                        >
                          {c.day}
                        </button>
                      </span>
                    )
                  })}
                </div>
              ))}
            </div>

            <div className="mt-3 flex items-center justify-between gap-3 border-t border-row-line pt-3">
              <span role="status" className="text-[13px] text-muted-strong">
                {days === null
                  ? 'Now pick an end date'
                  : `${days} ${days === 1 ? 'day' : 'days'} selected`}
              </span>
              <Button size="sm" onClick={close}>
                Done
              </Button>
            </div>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}

function DateButton({
  label,
  text,
  expanded,
  muted,
  compact,
  onClick,
}: {
  label: string
  text: string
  expanded: boolean
  muted?: boolean
  compact: boolean
  onClick: (el: HTMLButtonElement) => void
}) {
  return (
    <div className={cn('min-w-0', compact ? 'flex-none' : 'flex-[1_1_170px]')}>
      {compact ? null : (
        <span className="mb-1.5 block text-[13px] font-medium">{label}</span>
      )}
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={expanded}
        aria-label={`${label}: ${text}`}
        onClick={(e) => onClick(e.currentTarget)}
        className={cn(
          'flex w-full cursor-pointer items-center gap-2.5 rounded-md border border-input-border bg-white text-left transition-[border-color,box-shadow] duration-150',
          compact ? 'h-[42px] px-3 text-sm' : 'h-11 px-3.5 text-[15px]',
          'hover:border-muted-strong aria-expanded:border-brown aria-expanded:shadow-[0_0_0_3px_rgba(43,20,8,0.08)]',
        )}
      >
        <Icon name="calendar" size={18} className="text-muted-strong" />
        <span className={cn('num', muted && 'text-muted')}>{text}</span>
      </button>
    </div>
  )
}
