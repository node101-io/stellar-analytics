import { describe, expect, it } from 'vitest'
import { toCsv } from './csv'

describe('toCsv', () => {
  it('joins rows and quotes cells that need it', () => {
    expect(
      toCsv(
        ['a', 'b'],
        [
          ['x,y', 2],
          ['say "hi"', 3],
        ],
      ),
    ).toBe('a,b\n"x,y",2\n"say ""hi""",3')
  })
  it('neutralises formula injection', () => {
    expect(toCsv(['a'], [['=SUM(A1)'], ['+1'], ['safe']])).toBe(
      "a\n'=SUM(A1)\n'+1\nsafe",
    )
  })
})
