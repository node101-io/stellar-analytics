import { useId } from 'react'
import { SCENARIO_LABELS, useMockControls } from '#/data/mock-controls'
import type { MockScenario } from '#/data/mock-controls'

/** Footer control for demoing loading, empty and error states. Mock data only. */
export function MockSwitcher() {
  const controls = useMockControls()
  const id = useId()
  if (!controls) return null
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <label htmlFor={id}>Demo data:</label>
      <select
        id={id}
        value={controls.scenario}
        onChange={(e) => controls.setScenario(e.target.value as MockScenario)}
        className="h-8 cursor-pointer rounded-sm border border-line bg-white px-2 text-[13px] text-ink"
      >
        {(Object.keys(SCENARIO_LABELS) as MockScenario[]).map((k) => (
          <option key={k} value={k}>
            {SCENARIO_LABELS[k]}
          </option>
        ))}
      </select>
      <button
        type="button"
        onClick={() => controls.reset()}
        className="cursor-pointer border-0 bg-transparent p-0 text-[13px] text-muted-strong underline hover:text-brown"
      >
        Reset demo
      </button>
    </span>
  )
}
