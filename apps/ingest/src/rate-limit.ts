/**
 * Fixed-window counter per visitor key, in memory only. The key is the daily
 * visitor HMAC, not the IP, so no address is held here either. State resets on
 * restart and is not shared between instances: fine for the MVP.
 */

export interface RateLimitOptions {
  windowMs: number
  /** Over this many events per window: kept, labelled suspect. */
  suspectAfter: number
  /** Over this many: refused with 429 (only a counter is kept). */
  rejectAfter: number
}

export type RateVerdict = 'ok' | 'suspect' | 'reject'

/** What the app needs from a limiter. RateLimiter is the in-memory one; Workers add an edge limit (worker.ts). */
export interface Limiter {
  hit: (key: string, nowMs: number) => RateVerdict | Promise<RateVerdict>
}

export const DEFAULT_RATE_LIMIT: RateLimitOptions = {
  windowMs: 60_000,
  suspectAfter: 30,
  rejectAfter: 300,
}

export class RateLimiter implements Limiter {
  private readonly windows = new Map<string, { start: number; count: number }>()
  private readonly opts: RateLimitOptions

  constructor(opts: RateLimitOptions = DEFAULT_RATE_LIMIT) {
    this.opts = opts
  }

  hit(key: string, nowMs: number): RateVerdict {
    let w = this.windows.get(key)
    if (!w || nowMs - w.start >= this.opts.windowMs) {
      this.sweep(nowMs)
      w = { start: nowMs, count: 0 }
      this.windows.set(key, w)
    }
    w.count += 1
    if (w.count > this.opts.rejectAfter) return 'reject'
    if (w.count > this.opts.suspectAfter) return 'suspect'
    return 'ok'
  }

  /** Drop expired windows so memory stays bounded. */
  private sweep(nowMs: number): void {
    if (this.windows.size < 5000) return
    for (const [k, w] of this.windows)
      if (nowMs - w.start >= this.opts.windowMs) this.windows.delete(k)
  }
}
