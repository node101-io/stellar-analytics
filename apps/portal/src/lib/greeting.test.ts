import { describe, expect, it } from 'vitest'
import { greeting } from './greeting'

const at = (h: number) => new Date(2026, 11, 4, h, 0, 0)

describe('greeting', () => {
  it('follows the local hour', () => {
    expect(greeting(at(3))).toBe('Good evening.')
    expect(greeting(at(9))).toBe('Good morning.')
    expect(greeting(at(14))).toBe('Good afternoon.')
    expect(greeting(at(20))).toBe('Good evening.')
  })
})
