import { useId } from 'react'
import type { DateRangeValue, RangePreset } from '#/lib/date-range'
import { PRESET_LABELS, isValidRange, resolvePreset } from '#/lib/date-range'
import { DropdownSelect } from './dropdown'

const PRESETS: RangePreset[] = ['today', '7d', '30d', '90d', 'custom']

interface DateRangePickerProps {
  value: DateRangeValue
  onChange: (value: DateRangeValue) => void
  /** Today as YYYY-MM-DD (UTC). Injected so tests and mocks stay deterministic. */
  today: string
}

export function DateRangePicker({
  value,
  onChange,
  today,
}: DateRangePickerProps) {
  const id = useId()
  const valid = isValidRange(value, today)

  function pick(preset: RangePreset) {
    if (preset === 'custom') onChange({ ...value, preset: 'custom' })
    else onChange(resolvePreset(preset, today))
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <DropdownSelect
        label="Date range"
        icon="calendar"
        value={value.preset}
        onChange={pick}
        options={PRESETS.map((p) => ({ value: p, label: PRESET_LABELS[p] }))}
      />
      {value.preset === 'custom' ? (
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor={`${id}-from`} className="sr-only-clip">
            From
          </label>
          <input
            id={`${id}-from`}
            type="date"
            value={value.from}
            max={value.to}
            onChange={(e) => onChange({ ...value, from: e.target.value })}
            aria-invalid={!valid}
            className="h-[42px] rounded-md border border-line bg-white px-3 text-sm"
          />
          <span aria-hidden className="text-muted-strong">
            to
          </span>
          <label htmlFor={`${id}-to`} className="sr-only-clip">
            To
          </label>
          <input
            id={`${id}-to`}
            type="date"
            value={value.to}
            min={value.from}
            max={today}
            onChange={(e) => onChange({ ...value, to: e.target.value })}
            aria-invalid={!valid}
            className="h-[42px] rounded-md border border-line bg-white px-3 text-sm"
          />
        </div>
      ) : null}
    </div>
  )
}
