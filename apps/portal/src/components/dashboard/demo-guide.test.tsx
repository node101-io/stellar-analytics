// @vitest-environment jsdom
import type { Site } from '@n101/schemas'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { DemoGuideCard, showDemoGuide } from './demo-guide'

const site: Site = {
  id: 's_1',
  key: 'st_AbC12345',
  domain: 'demo.localhost',
  name: 'Demo site',
  status: 'verified',
  createdAt: '2026-12-01',
  verificationToken: 't',
  firstEventAt: null,
  storedEvents: 0,
}

describe('showDemoGuide', () => {
  const on = {
    demoLogin: true,
    isApi: true,
    owner: false,
    url: 'http://demo.localhost:8787/demo?site=x',
  }

  it('shows for a read-only visitor with the demo on', () => {
    expect(showDemoGuide(on)).toBe(true)
  })

  it.each([
    ['the demo flag is off', { demoLogin: false }],
    ['the data is the in-browser mock (no real tracker)', { isApi: false }],
    ['the person is an owner', { owner: true }],
    ['the site is not reachable locally', { url: null }],
  ])('hides when %s', (_why, change) => {
    expect(showDemoGuide({ ...on, ...change })).toBe(false)
  })
})

describe('DemoGuideCard', () => {
  it('links to the demo page in a new tab and tells what to do', () => {
    render(
      <DemoGuideCard
        site={site}
        url="http://demo.localhost:8787/demo?site=st_AbC12345"
      />,
    )
    const link = screen.getByRole('link', { name: /Open the demo page/ })
    expect(link.getAttribute('href')).toBe(
      'http://demo.localhost:8787/demo?site=st_AbC12345',
    )
    expect(link.getAttribute('target')).toBe('_blank')
    expect(link.getAttribute('rel')).toContain('noopener')
    expect(
      screen.getByRole('heading', { name: 'See the real tracker work' }),
    ).toBeTruthy()
    expect(screen.getByText(/goes up within a few seconds/)).toBeTruthy()
  })

  it('on a hosted demo it says where the page is served from, not what Safari needs', () => {
    render(
      <DemoGuideCard
        site={{ ...site, domain: 'api.example.org' }}
        url="https://api.example.org/demo?site=x"
      />,
    )
    expect(screen.queryByText(/etc\/hosts/)).toBeNull()
    expect(screen.getByText(/same host as the tracker/)).toBeTruthy()
  })

  it('mentions what Safari needs for this site', () => {
    render(
      <DemoGuideCard
        site={site}
        url="http://demo.localhost:8787/demo?site=x"
      />,
    )
    expect(screen.getByText('127.0.0.1 demo.localhost')).toBeTruthy()
  })
})
