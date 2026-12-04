import { describe, expect, it } from 'vitest'
import {
  formatCompact,
  formatDuration,
  formatMetric,
  formatNumber,
  formatPercent,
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
