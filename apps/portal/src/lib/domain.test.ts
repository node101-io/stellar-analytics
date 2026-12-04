import { describe, expect, it } from 'vitest'
import { cleanDomainInput } from './domain'

describe('cleanDomainInput', () => {
  it.each([
    ['aquila.finance', 'aquila.finance'],
    ['  Aquila.Finance  ', 'aquila.finance'],
    ['https://aquila.finance/', 'aquila.finance'],
    ['http://app.aquila.finance/swap?x=1#top', 'app.aquila.finance'],
    ['https://www.aquila.finance', 'aquila.finance'],
    ['aquila.finance:8080', 'aquila.finance'],
    ['aquila.finance.', 'aquila.finance'],
    ['', ''],
  ])('%j -> %j', (input, out) => {
    expect(cleanDomainInput(input)).toBe(out)
  })
})
