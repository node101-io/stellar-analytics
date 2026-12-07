import type { DateRangeValue, RangePreset } from '#/lib/date-range'
import { PRESET_LABELS, resolvePreset } from '#/lib/date-range'
import { DateRangeCalendar } from './date-range-calendar'
import { DropdownSelect } from './dropdown'

const PRESETS: RangePreset[] = ['today', '7d', '30d', '90d', 'custom']

interface DateRangePickerProps {
  value: DateRangeValue
  onChange: (value: DateRangeValue) => void
  /** Today as YYYY-MM-DD (UTC). Injected so tests and mocks stay deterministic. */
  today: string
}

/**
 * Preset menu; "Custom range" adds the same calendar popover as the erasure
 * form (From and To buttons, quick ranges, no future days).
 */
export function DateRangePicker({
  value,
  onChange,
  today,
}: DateRangePickerProps) {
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
        <DateRangeCalendar
          compact
          from={value.from}
          to={value.to}
          today={today}
          onChange={(r) => onChange({ preset: 'custom', ...r })}
        />
      ) : null}
    </div>
  )
}
