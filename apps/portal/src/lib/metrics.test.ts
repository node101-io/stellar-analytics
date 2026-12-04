import { describe, expect, it } from 'vitest'
import {
  evenTickIndexes,
  percentChange,
  pointsChange,
  shortDate,
} from './metrics'

describe('metrics helpers', () => {
  it('percentChange', () => {
    expect(percentChange(110, 100)).toBeCloseTo(10)
    expect(percentChange(90, 100)).toBeCloseTo(-10)
    expect(percentChange(5, 0)).toBeNull()
    expect(percentChange(5, null)).toBeNull()
  })
  it('pointsChange', () => {
    expect(pointsChange(38.5, 40.8)).toBeCloseTo(-2.3)
    expect(pointsChange(1, null)).toBeNull()
  })
  it('evenTickIndexes keeps first and last and stays within max', () => {
    expect(evenTickIndexes(0)).toEqual([])
    expect(evenTickIndexes(3)).toEqual([0, 1, 2])
    const t = evenTickIndexes(90, 7)
    expect(t).toHaveLength(7)
    expect(t[0]).toBe(0)
    expect(t[t.length - 1]).toBe(89)
  })
  it('shortDate', () => {
    expect(shortDate('2026-11-28')).toBe('28 Nov')
    expect(shortDate('2026-01-05')).toBe('5 Jan')
    expect(shortDate('bad')).toBe('bad')
  })
})
