import type { BreakdownDimension } from '@n101/schemas'

const regionNames =
  typeof Intl !== 'undefined' && 'DisplayNames' in Intl
    ? new Intl.DisplayNames(['en'], { type: 'region' })
    : null

/** Country code to display name. Only the 2-letter code is ever stored. */
export function countryName(code: string): string {
  try {
    return regionNames?.of(code) ?? code
  } catch {
    return code
  }
}

export function rowLabel(dimension: BreakdownDimension, key: string): string {
  if (dimension === 'country') return countryName(key)
  return key
}

/** A flag as a tiny inline SVG (3:2), used as a CSS background. No network, no assets. */
function flag(body: string): string {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 30 20' preserveAspectRatio='none'>${body}</svg>`
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") center / cover no-repeat`
}

const stripes = (colors: string[], vertical: boolean) =>
  colors
    .map((c, i) => {
      const n = colors.length
      return vertical
        ? `<rect x='${(30 / n) * i}' width='${30 / n + 0.05}' height='20' fill='${c}'/>`
        : `<rect y='${(20 / n) * i}' width='30' height='${20 / n + 0.05}' fill='${c}'/>`
    })
    .join('')

/** Five-pointed star centred on (cx, cy); `rot` turns it (degrees, 0 = a point straight up). */
function star(cx: number, cy: number, outer: number, rot = 0): string {
  const inner = outer * 0.382
  const pts = Array.from({ length: 10 }, (_, i) => {
    const r = i % 2 === 0 ? outer : inner
    const a = ((rot - 90 + i * 36) * Math.PI) / 180
    return `${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`
  })
  return `<polygon points='${pts.join(' ')}'/>`
}

/**
 * Small flags for the countries the Countries card shows most. Only the 2-letter
 * code is ever stored; this is purely how a code is drawn. Codes without an entry
 * simply show no flag.
 */
const FLAGS: Record<string, string> = {
  // Red field, white crescent opening to the right, white star.
  TR: flag(
    `<rect width='30' height='20' fill='#E30A17'/>` +
      `<circle cx='10.6' cy='10' r='5' fill='#fff'/><circle cx='12' cy='10' r='4' fill='#E30A17'/>` +
      `<g fill='#fff' transform='rotate(0)'>${star(16.2, 10, 2.7, 90)}</g>`,
  ),
  US: flag(
    `<rect width='30' height='20' fill='#fff'/>` +
      Array.from(
        { length: 7 },
        (_, i) =>
          `<rect y='${(i * 2 * 20) / 13}' width='30' height='${20 / 13}' fill='#B22234'/>`,
      ).join('') +
      `<rect width='12.6' height='${(7 * 20) / 13}' fill='#3C3B6E'/>`,
  ),
  DE: flag(stripes(['#000', '#DD0000', '#FFCE00'], false)),
  GB: flag(
    `<rect width='30' height='20' fill='#012169'/>` +
      `<path d='M0 0L30 20M30 0L0 20' stroke='#fff' stroke-width='4'/>` +
      `<path d='M0 0L30 20M30 0L0 20' stroke='#C8102E' stroke-width='1.6'/>` +
      `<path d='M15 0V20M0 10H30' stroke='#fff' stroke-width='6.5'/>` +
      `<path d='M15 0V20M0 10H30' stroke='#C8102E' stroke-width='4'/>`,
  ),
  NL: flag(stripes(['#AE1C28', '#fff', '#21468B'], false)),
  FR: flag(stripes(['#0055A4', '#fff', '#EF4135'], true)),
  SG: flag(
    `<rect width='30' height='10' fill='#ED2939'/><rect y='10' width='30' height='10' fill='#fff'/>` +
      `<circle cx='7.5' cy='5' r='3.3' fill='#fff'/><circle cx='9' cy='5' r='3' fill='#ED2939'/>` +
      `<g fill='#fff'>${[0, 1, 2, 3, 4].map((i) => star(11.6 + 2.5 * Math.cos(((i * 72 - 90) * Math.PI) / 180), 5 + 2.5 * Math.sin(((i * 72 - 90) * Math.PI) / 180), 0.8)).join('')}</g>`,
  ),
  NG: flag(stripes(['#008751', '#fff', '#008751'], true)),
  BR: flag(
    `<rect width='30' height='20' fill='#009C3B'/>` +
      `<polygon points='15,1.8 28,10 15,18.2 2,10' fill='#FFDF00'/>` +
      `<circle cx='15' cy='10' r='4.4' fill='#002776'/>`,
  ),
  IN: flag(
    stripes(['#FF9933', '#fff', '#138808'], false) +
      `<circle cx='15' cy='10' r='2.2' fill='none' stroke='#000080' stroke-width='0.7'/>`,
  ),
  AR: flag(
    stripes(['#74ACDF', '#fff', '#74ACDF'], false) +
      `<circle cx='15' cy='10' r='1.9' fill='#F6B40E'/>`,
  ),
  PH: flag(
    `<rect width='30' height='10' fill='#0038A8'/><rect y='10' width='30' height='10' fill='#CE1126'/>` +
      `<polygon points='0,0 0,20 13,10' fill='#fff'/><circle cx='4.2' cy='10' r='2' fill='#FCD116'/>`,
  ),
  IE: flag(stripes(['#169B62', '#fff', '#FF883E'], true)),
}

export function flagSwatch(code: string): string | undefined {
  return FLAGS[code]
}
