import { useLayoutEffect, useRef, useState } from 'react'
import { cn } from '#/lib/cn'

export interface SegmentOption<T extends string> {
  value: T
  label: string
}

interface SegmentedProps<T extends string> {
  label: string
  options: Array<SegmentOption<T>>
  value: T
  onChange: (value: T) => void
  className?: string
}

/**
 * Two-to-four way toggle. Each button exposes aria-pressed. A brown thumb
 * slides to the active option; until it is measured (server render, first
 * paint) the active button paints its own background so nothing is invisible.
 */
export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  className,
}: SegmentedProps<T>) {
  const buttons = useRef(new Map<string, HTMLButtonElement>())
  const [thumb, setThumb] = useState<{ left: number; width: number } | null>(
    null,
  )

  useLayoutEffect(() => {
    const measure = () => {
      const el = buttons.current.get(value)
      if (el && el.offsetWidth > 0)
        setThumb({ left: el.offsetLeft, width: el.offsetWidth })
    }
    measure()
    const ro =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    buttons.current.forEach((b) => ro?.observe(b))
    return () => ro?.disconnect()
  }, [value, options.length])

  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        'relative inline-flex gap-0.5 rounded-md border border-line bg-white p-[3px]',
        className,
      )}
    >
      {thumb ? (
        <span
          aria-hidden
          className="absolute top-[3px] bottom-[3px] rounded-[9px] bg-peach transition-[left,width] duration-300 ease-[var(--n101-ease)]"
          style={{ left: thumb.left, width: thumb.width }}
        />
      ) : null}
      {options.map((o) => {
        const on = o.value === value
        return (
          <button
            key={o.value}
            ref={(el) => {
              if (el) buttons.current.set(o.value, el)
              else buttons.current.delete(o.value)
            }}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(o.value)}
            className={cn(
              'relative inline-flex h-[34px] flex-1 cursor-pointer items-center justify-center rounded-[9px] border-0 px-3.5 text-sm font-medium whitespace-nowrap transition-colors duration-200 active:scale-[0.96]',
              on ? 'text-brown' : 'bg-transparent hover:bg-[#f5f1ee]',
              on && !thumb && 'bg-peach',
            )}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}
