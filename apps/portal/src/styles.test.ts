import { describe, expect, it } from 'vitest'
// The test (not the app) reads the stylesheet from disk: Vitest turns CSS imports
// into empty strings, which would make every check below pass for the wrong reason.
// eslint-disable-next-line no-restricted-imports
import { readFileSync } from 'node:fs'

const css = readFileSync(new URL('./styles.css', import.meta.url), 'utf8')

/** The palette lives in CSS variables; read them back so a token change cannot silently break contrast. */
const tokens = new Map(
  [...css.matchAll(/--n101-([a-z0-9-]+):\s*(#[0-9a-fA-F]{6});/g)].map((m) => [
    m[1] ?? '',
    m[2] ?? '',
  ]),
)

function luminance(hex: string): number {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function ratio(fg: string, bg: string): number {
  const a = luminance(tokens.get(fg) ?? '#000000')
  const b = luminance(tokens.get(bg) ?? '#ffffff')
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}

describe('palette', () => {
  it('reads the tokens from the stylesheet', () => {
    expect(tokens.size).toBeGreaterThan(40)
  })

  it("has the designer's December palette", () => {
    expect(tokens.get('sky')).toBe('#f2f2f2')
    expect(tokens.get('primary')).toBe('#f9a260')
    expect(tokens.get('primary-hover')).toBe('#f28e44')
    expect(tokens.get('peach')).toBe('#ffd2b0')
    expect(tokens.get('data-card')).toBe('#fce9da')
    expect(tokens.get('data-border')).toBe('#f4decd')
    expect(tokens.get('data-bar')).toBe('#e5e5e5')
    expect(tokens.get('chart-2')).toBe('#c2650a')
    expect(tokens.get('code-bg')).toBe('#1f1d1c')
  })

  it.each([
    ['brown', 'primary', 'text on a primary button'],
    ['brown', 'primary-hover', 'text on a hovered primary button'],
    ['brown', 'peach', 'selected segment'],
    ['text', 'sky', 'body text on the page'],
    ['text', 'data-card', 'body text on data cards'],
    ['muted-strong', 'data-card', 'secondary text on data cards'],
    ['muted-strong', 'sky', 'secondary text on the page'],
    ['muted', 'sky', 'muted text on the page'],
    ['muted', 'card', 'muted text on white'],
    ['sky-text', 'gray-soft', 'grey pill'],
    ['text', 'gray-soft', 'text over leaderboard bars'],
    ['text', 'banner', 'banner text'],
    ['text', 'peach', 'login hero text'],
    ['code-text', 'code-bg', 'code block'],
    ['data-accent', 'data-card', 'accent text on data cards'],
  ])('%s on %s keeps WCAG AA (4.5:1): %s', (fg, bg) => {
    expect(ratio(fg, bg)).toBeGreaterThanOrEqual(4.5)
  })
})
