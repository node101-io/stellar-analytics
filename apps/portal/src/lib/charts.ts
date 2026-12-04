export interface Padding {
  l: number
  r: number
  t: number
  b: number
}

export interface SmoothPath {
  line: string
  area: string
  points: Array<[number, number]>
}

const f = (v: number) => v.toFixed(1)

/**
 * Catmull-Rom style smooth path through `values`, clamped so curves never
 * overshoot the plot area. Same shape as the design's sparklines and chart.
 */
export function smoothPath(
  values: number[],
  width: number,
  height: number,
  pad: Padding,
  lo: number,
  hi: number,
): SmoothPath {
  const n = values.length
  if (n === 0) return { line: '', area: '', points: [] }
  const base = height - pad.b
  const top = pad.t
  const span = hi - lo || 1
  const points: Array<[number, number]> = values.map((v, i) => [
    pad.l + (n === 1 ? 0 : (i * (width - pad.l - pad.r)) / (n - 1)),
    top + (base - top) * (1 - (v - lo) / span),
  ])
  const clamp = (y: number) => Math.max(top, Math.min(base, y))
  const first = points[0] as [number, number]
  const last = points[n - 1] as [number, number]
  let line = `M${f(first[0])},${f(first[1])}`
  for (let i = 0; i < n - 1; i++) {
    const p1 = points[i] as [number, number]
    const p0 = points[i - 1] ?? p1
    const p2 = points[i + 1] as [number, number]
    const p3 = points[i + 2] ?? p2
    const c1x = p1[0] + (p2[0] - p0[0]) / 6
    const c1y = clamp(p1[1] + (p2[1] - p0[1]) / 6)
    const c2x = p2[0] - (p3[0] - p1[0]) / 6
    const c2y = clamp(p2[1] - (p3[1] - p1[1]) / 6)
    line += ` C${f(c1x)},${f(c1y)} ${f(c2x)},${f(c2y)} ${f(p2[0])},${f(p2[1])}`
  }
  const area = `${line} L${f(last[0])},${base} L${f(first[0])},${base} Z`
  return { line, area, points }
}

/** Range with a little headroom, used to scale sparklines. */
export function paddedRange(values: number[], ratio = 0.12): [number, number] {
  if (values.length === 0) return [0, 1]
  const lo = Math.min(...values)
  const hi = Math.max(...values)
  const pad = (hi - lo) * ratio || 1
  return [lo - pad, hi + pad]
}
