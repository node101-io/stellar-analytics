import type { Site } from '@n101/schemas'
import { describe, expect, it } from 'vitest'
import { getStartedSteps, progressText } from './get-started'

const base: Site = {
  id: 's',
  key: 'st_abcdef',
  domain: 'example.org',
  name: null,
  status: 'pending',
  createdAt: '2026-12-01',
  verificationToken: 't',
  firstEventAt: null,
  storedEvents: 0,
}
const done = (sites: Site[]) =>
  getStartedSteps(sites).filter((s) => s.done).length

describe('getStartedSteps', () => {
  it('no sites: only the account step is done', () => {
    expect(done([])).toBe(1)
  })
  it('a pending site completes "add site"', () => {
    expect(done([base])).toBe(2)
  })
  it('a verified site completes "verify"', () => {
    expect(done([{ ...base, status: 'verified' }])).toBe(3)
  })
  it('an event completes the last step', () => {
    expect(
      done([
        {
          ...base,
          status: 'verified',
          firstEventAt: '2026-12-02T10:00:00.000Z',
        },
      ]),
    ).toBe(4)
  })
  it('progress text', () => {
    expect(progressText(1, 4)).toBe('About 2 minutes left.')
    expect(progressText(3, 4)).toBe('About 1 minute left.')
    expect(progressText(4, 4)).toBe('All set. Your sites are reporting.')
  })
})
