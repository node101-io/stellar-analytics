import { describe, expect, it } from 'vitest'
import { relativeRecordName } from './add-site-flow'

describe('relativeRecordName', () => {
  it('shows the host part DNS providers expect', () => {
    expect(
      relativeRecordName('_node101-verify.aquila.finance', 'aquila.finance'),
    ).toBe('_node101-verify')
    expect(
      relativeRecordName(
        '_node101-verify.app.aquila.finance',
        'app.aquila.finance',
      ),
    ).toBe('_node101-verify')
  })
  it('leaves an unrelated name alone', () => {
    expect(relativeRecordName('other.example', 'aquila.finance')).toBe(
      'other.example',
    )
  })
})
