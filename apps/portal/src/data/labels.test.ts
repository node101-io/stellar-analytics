// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { countryName, flagSwatch } from './labels'

/** Pull the SVG back out of the CSS `url("data:image/svg+xml,...")` value. */
function svgOf(css: string): Document {
  const match = /url\("data:image\/svg\+xml,([^"]+)"\)/.exec(css)
  if (!match?.[1]) throw new Error('not an inline svg background')
  return new DOMParser().parseFromString(
    decodeURIComponent(match[1]),
    'image/svg+xml',
  )
}

const CODES = [
  'US',
  'TR',
  'DE',
  'GB',
  'NL',
  'FR',
  'SG',
  'NG',
  'BR',
  'IN',
  'AR',
  'PH',
  'IE',
]

describe('flagSwatch', () => {
  it.each(CODES)('%s is a well-formed inline SVG', (code) => {
    const doc = svgOf(flagSwatch(code) ?? '')
    expect(doc.querySelector('parsererror')).toBeNull()
    expect(doc.documentElement.getAttribute('viewBox')).toBe('0 0 30 20')
    expect(flagSwatch(code)).toMatch(/center \/ cover no-repeat$/)
  })

  it('draws the Turkish flag: red field, white crescent and a five-pointed star', () => {
    const doc = svgOf(flagSwatch('TR') ?? '')
    expect(doc.querySelector('rect')?.getAttribute('fill')).toBe('#E30A17')
    const white = [...doc.querySelectorAll('circle')].filter(
      (c) => c.getAttribute('fill') === '#fff',
    )
    const red = [...doc.querySelectorAll('circle')].filter(
      (c) => c.getAttribute('fill') === '#E30A17',
    )
    expect(white).toHaveLength(1) // the outer disc of the crescent
    expect(red).toHaveLength(1) // the cut-out that makes it a crescent
    const star = doc.querySelector('polygon')
    expect(star?.getAttribute('points')?.split(' ')).toHaveLength(10)
  })

  it('knows nothing about codes it has no flag for', () => {
    expect(flagSwatch('ZZ')).toBeUndefined()
    expect(flagSwatch('')).toBeUndefined()
  })

  it('names a country from its code', () => {
    expect(countryName('TR')).toMatch(/T[uü]rkiye|Turkey/)
    expect(countryName('XX1')).toBeTruthy()
  })
})
