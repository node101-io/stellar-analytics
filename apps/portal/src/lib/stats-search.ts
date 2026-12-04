import type { StatsQuery, TrustFilter } from '@n101/schemas'
import { z } from 'zod'
import type { DateRangeValue } from './date-range'
import { isValidRange, resolvePreset } from './date-range'

/**
 * Dashboard filters live in the URL so a view can be shared and survives
 * reload: ?range=30d&trust=all, or ?range=custom&from=2026-11-01&to=2026-11-15.
 */
export const statsSearchSchema = z.object({
  range: z
    .enum(['today', '7d', '30d', '90d', 'custom'])
    .optional()
    .catch(undefined),
  from: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .catch(undefined),
  to: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .catch(undefined),
  trust: z.enum(['verified', 'all']).optional().catch(undefined),
})
export type StatsSearch = z.infer<typeof statsSearchSchema>

export const DEFAULT_PRESET = '7d' as const

/** Search params to a concrete range and trust filter. Invalid custom ranges fall back to the default. */
export function resolveStatsSearch(
  search: StatsSearch,
  today: string,
): { range: DateRangeValue; trust: TrustFilter } {
  const trust = search.trust ?? 'verified'
  if (search.range === 'custom' && search.from && search.to) {
    const custom = {
      preset: 'custom' as const,
      from: search.from,
      to: search.to,
    }
    if (isValidRange(custom, today)) return { range: custom, trust }
  }
  const preset =
    search.range && search.range !== 'custom' ? search.range : DEFAULT_PRESET
  return { range: resolvePreset(preset, today), trust }
}

/** Range and trust back to compact search params (defaults are omitted). */
export function toStatsSearch(
  range: DateRangeValue,
  trust: TrustFilter,
): StatsSearch {
  return {
    ...(range.preset !== DEFAULT_PRESET ? { range: range.preset } : {}),
    ...(range.preset === 'custom' ? { from: range.from, to: range.to } : {}),
    ...(trust !== 'verified' ? { trust } : {}),
  }
}

export function statsQuery(
  siteId: string,
  range: DateRangeValue,
  trust: TrustFilter,
): StatsQuery {
  return { siteId, from: range.from, to: range.to, trust }
}
