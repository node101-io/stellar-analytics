import { describe, expect, it } from 'vitest'
import { scriptTagParts, scriptTagText } from './script-tag'

describe('script tag', () => {
  const site = { key: 'st_7Kq2Xm' }
  it('uses a versioned URL, SRI and the site key', () => {
    const p = scriptTagParts(site)
    expect(p.src).toMatch(/\/v\/\d+\.\d+\.\d+\/sc\.js$/)
    expect(p.integrity).toMatch(/^sha384-[A-Za-z0-9+/]{64}$/)
    expect(p.siteKey).toBe('st_7Kq2Xm')
  })
  it('never points at a "latest" URL', () => {
    expect(scriptTagText(site)).not.toMatch(/latest/i)
  })
  it('is one line with defer, integrity, crossorigin and data-site', () => {
    const t = scriptTagText(site)
    expect(t).not.toContain('\n')
    expect(t).toContain(' defer ')
    expect(t).toContain('integrity="sha384-')
    expect(t).toContain('crossorigin="anonymous"')
    expect(t).toContain('data-site="st_7Kq2Xm"')
    expect(t.endsWith('></script>')).toBe(true)
  })
})
