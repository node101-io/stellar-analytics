import type { Site } from '@n101/schemas'

/** Demo conditions. Selected from the footer switcher while data is mocked. */
export type MockScenario =
  'default' | 'new-account' | 'empty' | 'slow' | 'error'

export const SCENARIO_LABELS: Record<MockScenario, string> = {
  default: 'Normal data',
  'new-account': 'New account (no sites)',
  empty: 'Sites with no events yet',
  slow: 'Slow responses (loading states)',
  error: 'Failing requests (error states)',
}

export interface MockState {
  scenario: MockScenario
  /** Sites the user added in this browser. */
  sites: Site[]
  /** DNS checks per site id. The mock finds the record on the second check. */
  attempts: Record<string, number>
  /** Site ids verified in this browser (overrides fixture status). */
  verified: string[]
  /** Set when the user created an account in the demo (replaces the sample tenant). */
  profile: { org: string; name: string; email: string } | null
}

const EMPTY: MockState = {
  scenario: 'default',
  sites: [],
  attempts: {},
  verified: [],
  profile: null,
}

export interface MockStore {
  read: () => MockState
  update: (patch: (s: MockState) => MockState) => void
  subscribe: (listener: () => void) => () => void
  reset: () => void
}

export function createMockStore(
  storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>,
  key = 'n101.mock.v1',
): MockStore {
  const listeners = new Set<() => void>()
  let cache: MockState | null = null

  const load = (): MockState => {
    if (cache) return cache
    try {
      const raw = storage?.getItem(key)
      cache = raw
        ? { ...EMPTY, ...(JSON.parse(raw) as Partial<MockState>) }
        : { ...EMPTY }
    } catch {
      cache = { ...EMPTY }
    }
    return cache
  }
  const save = (next: MockState) => {
    cache = next
    try {
      storage?.setItem(key, JSON.stringify(next))
    } catch {
      // storage full or blocked: keep working in memory
    }
    listeners.forEach((l) => l())
  }

  return {
    read: load,
    update: (patch) => save(patch(load())),
    subscribe: (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    reset: () => {
      try {
        storage?.removeItem(key)
      } catch {
        // ignore
      }
      save({ ...EMPTY })
    },
  }
}
