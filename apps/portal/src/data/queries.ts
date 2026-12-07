import type { AddSiteInput, BreakdownQuery, StatsQuery } from '@n101/schemas'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRepository } from './provider'
import type { AnalyticsRepository } from './repository'

/**
 * Query hooks. Keys start with the repository id so caches from different
 * data sources never mix. Components use these, never the repository directly.
 */

/**
 * Live sources refresh on a timer. TanStack Query pauses it while the tab is
 * hidden and refetches on focus, so a background tab costs nothing. Unchanged
 * data keeps its identity (structural sharing), so nothing re-renders.
 */
function live(repo: AnalyticsRepository): { refetchInterval: number | false } {
  return { refetchInterval: repo.refreshMs ?? false }
}

export function useSites() {
  const repo = useRepository()
  return useQuery({
    queryKey: [repo.id, 'sites'],
    queryFn: () => repo.listSites(),
    ...live(repo),
  })
}

export function useSite(siteId: string) {
  const repo = useRepository()
  return useQuery({
    queryKey: [repo.id, 'site', siteId],
    queryFn: () => repo.getSite(siteId),
    ...live(repo),
  })
}

export function useSparkline(siteId: string) {
  const repo = useRepository()
  return useQuery({
    queryKey: [repo.id, 'sparkline', siteId],
    queryFn: () => repo.getSiteSparkline(siteId),
    ...live(repo),
  })
}

export function useSummary(q: StatsQuery) {
  const repo = useRepository()
  return useQuery({
    queryKey: [repo.id, 'summary', q],
    queryFn: () => repo.getSummary(q),
    ...live(repo),
  })
}

export function useTimeseries(q: StatsQuery) {
  const repo = useRepository()
  return useQuery({
    queryKey: [repo.id, 'timeseries', q],
    queryFn: () => repo.getTimeseries(q),
    ...live(repo),
  })
}

export function useBreakdown(q: BreakdownQuery) {
  const repo = useRepository()
  return useQuery({
    queryKey: [repo.id, 'breakdown', q],
    queryFn: () => repo.getBreakdown(q),
    ...live(repo),
  })
}

export function useCustomEvents(q: StatsQuery) {
  const repo = useRepository()
  return useQuery({
    queryKey: [repo.id, 'events', q],
    queryFn: () => repo.listEvents(q),
    ...live(repo),
  })
}

export function useTenant() {
  const repo = useRepository()
  return useQuery({
    queryKey: [repo.id, 'tenant'],
    queryFn: () => repo.getTenant(),
  })
}

export function useAddSite() {
  const repo = useRepository()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: AddSiteInput) => repo.addSite(input),
    onSuccess: () => qc.invalidateQueries({ queryKey: [repo.id, 'sites'] }),
  })
}

export function useVerifySite() {
  const repo = useRepository()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (siteId: string) => repo.verifySite(siteId),
    onSuccess: () => qc.invalidateQueries({ queryKey: [repo.id] }),
  })
}
