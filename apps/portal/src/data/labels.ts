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

/** Small CSS swatch standing in for a flag. Decorative only. */
const FLAGS: Record<string, string> = {
  US: 'linear-gradient(180deg,#B22234 0 33%,#fff 33% 66%,#3C3B6E 66%)',
  TR: '#E30A17',
  DE: 'linear-gradient(180deg,#000 0 33%,#DD0000 33% 66%,#FFCE00 66%)',
  GB: 'linear-gradient(180deg,#012169 0 50%,#C8102E 50%)',
  NL: 'linear-gradient(180deg,#AE1C28 0 33%,#fff 33% 66%,#21468B 66%)',
  FR: 'linear-gradient(90deg,#0055A4 0 33%,#fff 33% 66%,#EF4135 66%)',
  SG: 'linear-gradient(180deg,#ED2939 0 50%,#fff 50%)',
  NG: 'linear-gradient(90deg,#008751 0 33%,#fff 33% 66%,#008751 66%)',
  BR: 'linear-gradient(180deg,#009C3B 0 50%,#FFDF00 50%)',
  IN: 'linear-gradient(180deg,#FF9933 0 33%,#fff 33% 66%,#138808 66%)',
  AR: 'linear-gradient(180deg,#74ACDF 0 33%,#fff 33% 66%,#74ACDF 66%)',
  PH: 'linear-gradient(180deg,#0038A8 0 50%,#CE1126 50%)',
  IE: 'linear-gradient(90deg,#169B62 0 33%,#fff 33% 66%,#FF883E 66%)',
}

export function flagSwatch(code: string): string | undefined {
  return FLAGS[code]
}
