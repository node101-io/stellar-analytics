import { describe, expect, it } from 'vitest'
import {
  addMonths,
  finishSelection,
  monthCells,
  monthLabel,
  moveFocus,
  pickDate,
  rangePresets,
  selectedDays,
} from './calendar'

describe('monthCells', () => {
  it('builds Monday-first full weeks (December 2026 starts on a Tuesday)', () => {
    const cells = monthCells(2026, 11)
    expect(cells.length % 7).toBe(0)
    expect(cells[0]).toEqual({ iso: '2026-11-30', day: 30, inMonth: false })
    expect(cells[1]).toEqual({ iso: '2026-12-01', day: 1, inMonth: true })
    expect(cells.filter((c) => c.inMonth)).toHaveLength(31)
    expect(cells[cells.length - 1]?.inMonth).toBe(false)
  })
  it('handles a month that starts on Monday (June 2026) and leap February', () => {
    expect(monthCells(2026, 5)[0]?.iso).toBe('2026-06-01')
    expect(monthCells(2028, 1).filter((c) => c.inMonth)).toHaveLength(29)
  })
})

describe('months', () => {
  it('adds months across years', () => {
    expect(addMonths(2026, 11, 1)).toEqual({ year: 2027, month0: 0 })
    expect(addMonths(2026, 0, -1)).toEqual({ year: 2025, month0: 11 })
    expect(monthLabel(2026, 10)).toBe('November 2026')
  })
})

describe('pickDate (two-click range)', () => {
  const start = { from: '2026-11-01', to: '2026-11-30', stage: 0 as const }
  it('first click starts a new range and waits for the end', () => {
    expect(pickDate(start, '2026-11-10')).toEqual({
      from: '2026-11-10',
      to: null,
      stage: 1,
    })
  })
  it('second click sets the end', () => {
    expect(
      pickDate({ from: '2026-11-10', to: null, stage: 1 }, '2026-11-20'),
    ).toEqual({
      from: '2026-11-10',
      to: '2026-11-20',
      stage: 0,
    })
  })
  it('a second click on the same day is a one-day range', () => {
    const r = pickDate({ from: '2026-11-10', to: null, stage: 1 }, '2026-11-10')
    expect(r).toEqual({ from: '2026-11-10', to: '2026-11-10', stage: 0 })
    expect(selectedDays(r)).toBe(1)
  })
  it('clicking before the start while no end is chosen restarts from there', () => {
    expect(
      pickDate({ from: '2026-11-10', to: null, stage: 1 }, '2026-11-02'),
    ).toEqual({
      from: '2026-11-02',
      to: null,
      stage: 1,
    })
  })
  it('editing the end of a complete range: an earlier day swaps the ends', () => {
    expect(
      pickDate(
        { from: '2026-11-10', to: '2026-11-20', stage: 1 },
        '2026-11-02',
      ),
    ).toEqual({
      from: '2026-11-02',
      to: '2026-11-10',
      stage: 0,
    })
  })
  it('counts days inclusively and finishes an open range as one day', () => {
    expect(
      selectedDays({ from: '2026-11-01', to: '2026-11-30', stage: 0 }),
    ).toBe(30)
    expect(selectedDays({ from: '2026-11-01', to: null, stage: 1 })).toBeNull()
    expect(finishSelection({ from: '2026-11-05', to: null, stage: 1 })).toEqual(
      { from: '2026-11-05', to: '2026-11-05' },
    )
  })
})

describe('rangePresets', () => {
  const p = Object.fromEntries(rangePresets('2026-12-04').map((x) => [x.id, x]))
  it('rolling ranges end today and are inclusive', () => {
    expect(p['7d']).toMatchObject({ from: '2026-11-28', to: '2026-12-04' })
    expect(p['30d']).toMatchObject({ from: '2026-11-05', to: '2026-12-04' })
    expect(p['90d']).toMatchObject({ from: '2026-09-06', to: '2026-12-04' })
  })
  it('calendar ranges', () => {
    expect(p['this-month']).toMatchObject({
      from: '2026-12-01',
      to: '2026-12-04',
    })
    expect(p['last-month']).toMatchObject({
      from: '2026-11-01',
      to: '2026-11-30',
    })
    expect(p['this-year']).toMatchObject({
      from: '2026-01-01',
      to: '2026-12-04',
    })
  })
  it('last month in January is December of the previous year', () => {
    const jan = Object.fromEntries(
      rangePresets('2027-01-15').map((x) => [x.id, x]),
    )
    expect(jan['last-month']).toMatchObject({
      from: '2026-12-01',
      to: '2026-12-31',
    })
  })
})

describe('moveFocus', () => {
  it('arrows move by day and week', () => {
    expect(moveFocus('2026-11-10', 'ArrowLeft', '2026-12-04')).toBe(
      '2026-11-09',
    )
    expect(moveFocus('2026-11-10', 'ArrowDown', '2026-12-04')).toBe(
      '2026-11-17',
    )
    expect(moveFocus('2026-11-10', 'ArrowUp', '2026-12-04')).toBe('2026-11-03')
  })
  it('never moves past today', () => {
    expect(moveFocus('2026-12-04', 'ArrowRight', '2026-12-04')).toBe(
      '2026-12-04',
    )
    expect(moveFocus('2026-11-30', 'PageDown', '2026-12-04')).toBe('2026-12-04')
  })
  it('page keys keep the day when possible and clamp short months', () => {
    expect(moveFocus('2026-10-31', 'PageDown', '2026-12-31')).toBe('2026-11-30')
    expect(moveFocus('2026-03-15', 'PageUp', '2026-12-04')).toBe('2026-02-15')
    expect(moveFocus('2026-11-10', 'x', '2026-12-04')).toBeNull()
  })
})
