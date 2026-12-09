/**
 * The few Cloudflare Workers runtime types the ingest uses, declared
 * structurally so the package typechecks without @cloudflare/workers-types
 * (whose globals clash with @types/node). They match the real bindings.
 */

export type D1Value = string | number | null

export interface D1Meta {
  changes: number
}

export interface D1Result<T> {
  results: T[]
  meta: D1Meta
}

export interface D1PreparedStatement {
  bind: (...values: D1Value[]) => D1PreparedStatement
  first: <T = Record<string, D1Value>>() => Promise<T | null>
  all: <T = Record<string, D1Value>>() => Promise<D1Result<T>>
  run: () => Promise<D1Result<unknown>>
}

export interface D1Database {
  prepare: (sql: string) => D1PreparedStatement
  /** Runs the statements in one transaction: all or nothing. */
  batch: (statements: D1PreparedStatement[]) => Promise<D1Result<unknown>[]>
}

/** Static assets binding (`assets.binding` in wrangler.jsonc). */
export interface Fetcher {
  fetch: (input: Request | string) => Promise<Response>
}

/** Rate limiting binding (`ratelimits` in wrangler.jsonc). */
export interface RateLimit {
  limit: (options: { key: string }) => Promise<{ success: boolean }>
}
