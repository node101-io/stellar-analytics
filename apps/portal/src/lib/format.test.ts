import { describe, expect, it } from 'vitest'
import {
  formatCompact,
  formatDate,
  formatDuration,
  formatMetric,
  formatNumber,
  formatPercent,
  formatTime,
} from './format'

describe('format', () => {
  it('formats numbers with thousands separators', () => {
    expect(formatNumber(48210)).toBe('48,210')
    expect(formatNumber(0.6)).toBe('1')
  })
  it('formats compact numbers', () => {
    expect(formatCompact(999)).toBe('999')
    expect(formatCompact(1234)).toBe('1.2K')
  })
  it('formats percentages', () => {
    expect(formatPercent(12.43)).toBe('12.4%')
    expect(formatPercent(50, 0)).toBe('50%')
  })
  it('formats durations as minutes and seconds', () => {
    expect(formatDuration(0)).toBe('0m 00s')
    expect(formatDuration(125)).toBe('2m 05s')
    expect(formatDuration(-4)).toBe('0m 00s')
  })
  it('dispatches by metric format', () => {
    expect(formatMetric(61, 'duration')).toBe('1m 01s')
    expect(formatMetric(40, 'percent')).toBe('40.0%')
    expect(formatMetric(1500, 'number')).toBe('1,500')
  })
})

describe('dates', () => {
  it('formats dates and times in UTC', () => {
    expect(formatDate('2026-01-12')).toBe('12 Jan 2026')
    expect(formatDate('2026-12-04T23:59:00.000Z')).toBe('4 Dec 2026')
    expect(formatTime('2026-12-04T06:05:00.000Z')).toBe('06:05')
  })
  it('returns the input for invalid values', () => {
    expect(formatDate('nope')).toBe('nope')
  })
})
