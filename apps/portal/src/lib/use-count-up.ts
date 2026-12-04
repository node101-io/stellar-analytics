import { useEffect, useRef, useState } from 'react'

/** Animate from the previous value to `target` (ease-out cubic, 900ms). */
export function useCountUp(target: number, durationMs = 900): number {
  const [shown, setShown] = useState(target)
  const fromRef = useRef(0)
  const firstRef = useRef(true)

  useEffect(() => {
    const reduce =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduce || typeof requestAnimationFrame === 'undefined') {
      setShown(target)
      fromRef.current = target
      return
    }
    const from = firstRef.current ? 0 : fromRef.current
    firstRef.current = false
    let raf = 0
    let t0: number | null = null
    const step = (t: number) => {
      t0 ??= t
      const k = Math.min(1, (t - t0) / durationMs)
      const eased = 1 - Math.pow(1 - k, 3)
      const v = from + (target - from) * eased
      fromRef.current = v
      setShown(v)
      if (k < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [target, durationMs])

  return shown
}
