import type { TrustFilter } from '@n101/schemas'
import type { DateRangeValue } from '#/lib/date-range'
import { DateRangePicker } from '../ui/date-range-picker'
import { Segmented } from '../ui/segmented'

interface StatsControlsProps {
  range: DateRangeValue
  trust: TrustFilter
  today: string
  onChange: (range: DateRangeValue, trust: TrustFilter) => void
}

/** Date range and "Verified only / Include suspect", shared by dashboard and events. */
export function StatsControls({
  range,
  trust,
  today,
  onChange,
}: StatsControlsProps) {
  return (
    <>
      <DateRangePicker
        value={range}
        today={today}
        onChange={(r) => onChange(r, trust)}
      />
      <Segmented
        label="Traffic filter"
        value={trust}
        onChange={(t) => onChange(range, t)}
        options={[
          { value: 'verified', label: 'Verified only' },
          { value: 'all', label: 'Include suspect' },
        ]}
      />
    </>
  )
}
