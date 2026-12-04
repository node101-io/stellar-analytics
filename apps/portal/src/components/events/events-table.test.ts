import type { CustomEventRow } from '@n101/schemas'
import { describe, expect, it } from 'vitest'
import { filterAndSort } from './events-table'

const row = (name: string, count: number): CustomEventRow => ({
  name,
  count,
  uniqueVisitors: count,
  sharePct: 0,
  trend: [count],
  lastSeen: '2026-12-04T10:00:00.000Z',
})
const rows = [
  row('swap_started', 20),
  row('wallet_connect_click', 50),
  row('claim_rewards', 5),
]

describe('filterAndSort', () => {
  it('sorts by count', () => {
    expect(filterAndSort(rows, '', 'count', 'desc').map((r) => r.name)).toEqual(
      ['wallet_connect_click', 'swap_started', 'claim_rewards'],
    )
    expect(filterAndSort(rows, '', 'count', 'asc').map((r) => r.name)).toEqual([
      'claim_rewards',
      'swap_started',
      'wallet_connect_click',
    ])
  })
  it('sorts by name', () => {
    expect(filterAndSort(rows, '', 'name', 'asc').map((r) => r.name)).toEqual([
      'claim_rewards',
      'swap_started',
      'wallet_connect_click',
    ])
    expect(filterAndSort(rows, '', 'name', 'desc')[0]?.name).toBe(
      'wallet_connect_click',
    )
  })
  it('filters case-insensitively and does not mutate input', () => {
    expect(
      filterAndSort(rows, ' SWAP ', 'count', 'desc').map((r) => r.name),
    ).toEqual(['swap_started'])
    expect(rows.map((r) => r.name)[0]).toBe('swap_started')
  })
})
