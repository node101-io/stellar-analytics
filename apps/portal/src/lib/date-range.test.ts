import { describe, expect, it } from 'vitest'
import {
  addDays,
  comparisonLabel,
  dayCount,
  eachDay,
  isValidRange,
  previousRange,
  resolvePreset,
} from './date-range'

describe('date-range', () => {
  it('adds days across month boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
  })
  it('counts inclusive days', () => {
    expect(dayCount({ from: '2026-12-01', to: '2026-12-01' })).toBe(1)
    expect(dayCount({ from: '2026-12-01', to: '2026-12-07' })).toBe(7)
  })
  it('resolves presets ending today', () => {
    expect(resolvePreset('today', '2026-12-04')).toEqual({
      preset: 'today',
      from: '2026-12-04',
      to: '2026-12-04',
    })
    const r = resolvePreset('7d', '2026-12-04')
    expect(r.from).toBe('2026-11-28')
    expect(dayCount(r)).toBe(7)
    expect(dayCount(resolvePreset('90d', '2026-12-04'))).toBe(90)
  })
  it('lists each day in a range', () => {
    expect(eachDay({ from: '2026-12-01', to: '2026-12-03' })).toEqual([
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
    ])
  })
  it('computes the previous range of equal length', () => {
    expect(previousRange({ from: '2026-11-28', to: '2026-12-04' })).toEqual({
      from: '2026-11-21',
      to: '2026-11-27',
    })
  })
  it('labels comparisons', () => {
    expect(comparisonLabel(resolvePreset('7d', '2026-12-04'))).toBe(
      'vs previous 7 days',
    )
    expect(
      comparisonLabel({
        preset: 'custom',
        from: '2026-12-01',
        to: '2026-12-03',
      }),
    ).toBe('vs previous 3 days')
  })
  it('validates ranges', () => {
    expect(
      isValidRange({ from: '2026-12-01', to: '2026-12-04' }, '2026-12-04'),
    ).toBe(true)
    expect(
      isValidRange({ from: '2026-12-05', to: '2026-12-04' }, '2026-12-04'),
    ).toBe(false)
    expect(
      isValidRange({ from: '2026-12-01', to: '2026-12-09' }, '2026-12-04'),
    ).toBe(false)
  })
})
