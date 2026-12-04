import { useSyncExternalStore } from 'react'
import { MockRepository } from './mock/mock-repository'
import type { MockScenario } from './mock/store'
import { SCENARIO_LABELS } from './mock/store'
import { useRepository } from './provider'

export { SCENARIO_LABELS }
export type { MockScenario }

export interface MockControls {
  scenario: MockScenario
  setScenario: (s: MockScenario) => void
  /** Forget added sites, verification and scenario. */
  reset: () => void
}

/** Demo controls. Returns null when the data source is not the mock. */
export function useMockControls(): MockControls | null {
  const repo = useRepository()
  const store = repo instanceof MockRepository ? repo.store : null
  const scenario = useSyncExternalStore(
    (cb) => store?.subscribe(cb) ?? (() => undefined),
    () => store?.read().scenario ?? 'default',
    (): MockScenario => 'default',
  )
  if (!store) return null
  return {
    scenario,
    setScenario: (s) => store.update((st) => ({ ...st, scenario: s })),
    reset: () => store.reset(),
  }
}
