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

/** Two-to-four way toggle. Each button exposes aria-pressed. */
export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  className,
}: SegmentedProps<T>) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        'inline-flex gap-0.5 rounded-md border border-line bg-white p-[3px]',
        className,
      )}
    >
      {options.map((o) => {
        const on = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(o.value)}
            className={cn(
              'inline-flex h-[34px] cursor-pointer items-center rounded-[9px] border-0 px-3.5 text-sm font-medium whitespace-nowrap',
              on ? 'bg-brown text-white' : 'bg-transparent hover:bg-[#f5f1ee]',
            )}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}
