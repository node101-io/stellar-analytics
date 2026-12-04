import { describe, expect, it } from 'vitest'
import { paddedRange, smoothPath } from './charts'

const pad = { l: 2, r: 5, t: 5, b: 5 }

describe('smoothPath', () => {
  it('returns empty output for no data', () => {
    expect(smoothPath([], 100, 40, pad, 0, 1)).toEqual({
      line: '',
      area: '',
      points: [],
    })
  })
  it('builds a path with one point per value and a closed area', () => {
    const p = smoothPath([1, 3, 2, 5], 112, 40, pad, 0, 6)
    expect(p.points).toHaveLength(4)
    expect(p.line.startsWith('M')).toBe(true)
    expect(p.line.match(/C/g)).toHaveLength(3)
    expect(p.area.endsWith('Z')).toBe(true)
  })
  it('keeps every point inside the plot area', () => {
    const p = smoothPath([0, 10, 0, 10], 100, 50, pad, 0, 10)
    for (const [, y] of p.points) {
      expect(y).toBeGreaterThanOrEqual(pad.t)
      expect(y).toBeLessThanOrEqual(50 - pad.b)
    }
  })
  it('handles a single value', () => {
    expect(smoothPath([4], 100, 40, pad, 0, 8).points).toHaveLength(1)
  })
})

describe('paddedRange', () => {
  it('adds headroom and survives flat data', () => {
    const [lo, hi] = paddedRange([5, 5, 5])
    expect(lo).toBeLessThan(5)
    expect(hi).toBeGreaterThan(5)
  })
})
