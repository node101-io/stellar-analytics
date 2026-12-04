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
  /** Demo sign-up: start from an empty account named after the new project. */
  startNewAccount: (profile: {
    org: string
    name: string
    email: string
  }) => void
  /** Demo log-in: the sample tenant with its data. */
  startSampleAccount: () => void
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
    startNewAccount: (profile) => {
      store.reset()
      store.update((st) => ({ ...st, scenario: 'new-account', profile }))
    },
    startSampleAccount: () => {
      store.update((st) => ({
        ...st,
        scenario: st.scenario === 'new-account' ? 'default' : st.scenario,
        profile: null,
      }))
    },
  }
}
