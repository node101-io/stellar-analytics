import { describe, expect, it } from 'vitest'
import {
  resolveStatsSearch,
  statsQuery,
  statsSearchSchema,
  toStatsSearch,
} from './stats-search'

const TODAY = '2026-12-04'

describe('stats search', () => {
  it('defaults to the last 7 days, verified only', () => {
    const { range, trust } = resolveStatsSearch({}, TODAY)
    expect(range).toEqual({ preset: '7d', from: '2026-11-28', to: TODAY })
    expect(trust).toBe('verified')
  })
  it('resolves presets and trust', () => {
    const r = resolveStatsSearch({ range: '30d', trust: 'all' }, TODAY)
    expect(r.range.preset).toBe('30d')
    expect(r.range.from).toBe('2026-11-05')
    expect(r.trust).toBe('all')
  })
  it('accepts a valid custom range', () => {
    const r = resolveStatsSearch(
      { range: 'custom', from: '2026-11-01', to: '2026-11-15' },
      TODAY,
    )
    expect(r.range).toEqual({
      preset: 'custom',
      from: '2026-11-01',
      to: '2026-11-15',
    })
  })
  it('falls back on an invalid or future custom range', () => {
    expect(
      resolveStatsSearch(
        { range: 'custom', from: '2026-11-15', to: '2026-11-01' },
        TODAY,
      ).range.preset,
    ).toBe('7d')
    expect(
      resolveStatsSearch(
        { range: 'custom', from: '2026-11-15', to: '2027-01-01' },
        TODAY,
      ).range.preset,
    ).toBe('7d')
    expect(resolveStatsSearch({ range: 'custom' }, TODAY).range.preset).toBe(
      '7d',
    )
  })
  it('survives garbage in the URL', () => {
    const parsed = statsSearchSchema.parse({
      range: 'forever',
      from: 'x',
      trust: 'maybe',
    })
    expect(parsed).toEqual({})
  })
  it('round-trips and omits defaults', () => {
    expect(
      toStatsSearch(resolveStatsSearch({}, TODAY).range, 'verified'),
    ).toEqual({})
    const custom = {
      preset: 'custom' as const,
      from: '2026-11-01',
      to: '2026-11-15',
    }
    const back = toStatsSearch(custom, 'all')
    expect(back).toEqual({
      range: 'custom',
      from: '2026-11-01',
      to: '2026-11-15',
      trust: 'all',
    })
    expect(resolveStatsSearch(back, TODAY).range).toEqual(custom)
  })
  it('builds the repository query', () => {
    expect(
      statsQuery('s1', { preset: '7d', from: '2026-11-28', to: TODAY }, 'all'),
    ).toEqual({
      siteId: 's1',
      from: '2026-11-28',
      to: TODAY,
      trust: 'all',
    })
  })
})
