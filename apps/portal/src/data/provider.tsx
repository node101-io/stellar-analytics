import { useQueryClient } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { createContext, useContext, useEffect, useState } from 'react'
import { ApiRepository } from './api/api-repository'
import { API_URL, REFRESH_MS, sessionStore } from './auth'
import { MockRepository } from './mock/mock-repository'
import { createMockStore } from './mock/store'
import type { AnalyticsRepository } from './repository'

const RepositoryContext = createContext<AnalyticsRepository | null>(null)

/** Choose the data source from VITE_DATA_SOURCE: 'mock' (default) or 'api'. */
export function createRepository(): AnalyticsRepository {
  // Typed as string: env values are text at runtime, whatever the .d.ts says.
  const source: string = import.meta.env.VITE_DATA_SOURCE ?? 'mock'
  if (source === 'mock') {
    const storage =
      typeof window === 'undefined' ? undefined : window.localStorage
    return new MockRepository({ store: createMockStore(storage) })
  }
  if (source === 'api') {
    return new ApiRepository({
      baseUrl: API_URL,
      // `pnpm dev:api` sets a short interval so the demo's numbers move quickly.
      ...(REFRESH_MS ? { refreshMs: REFRESH_MS } : {}),
      // The session ended (expired, or removed from the team): back to log in.
      onUnauthorized: () => {
        sessionStore.set(null)
        if (typeof window !== 'undefined') window.location.assign('/login')
      },
    })
  }
  throw new Error(`Unknown VITE_DATA_SOURCE="${source}". Use "mock" or "api".`)
}

export function RepositoryProvider({
  repository,
  children,
}: {
  repository?: AnalyticsRepository
  children: ReactNode
}) {
  const [repo] = useState(() => repository ?? createRepository())
  const queryClient = useQueryClient()

  // When mock state changes, cached queries are stale. A scenario switch resets
  // them entirely, so loading and error states show up as they would on a first
  // visit. Other changes (site added, DNS verified) just refetch.
  useEffect(() => {
    if (!(repo instanceof MockRepository)) return undefined
    let scenario = repo.store.read().scenario
    return repo.store.subscribe(() => {
      const next = repo.store.read().scenario
      if (next !== scenario) {
        scenario = next
        void queryClient.resetQueries()
      } else {
        void queryClient.invalidateQueries()
      }
    })
  }, [repo, queryClient])

  return (
    <RepositoryContext.Provider value={repo}>
      {children}
    </RepositoryContext.Provider>
  )
}

export function useRepository(): AnalyticsRepository {
  const repo = useContext(RepositoryContext)
  if (!repo)
    throw new Error('useRepository must be used inside <RepositoryProvider>')
  return repo
}
