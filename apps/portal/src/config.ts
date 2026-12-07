/**
 * Product-level constants. Everything that may change (name, copy claims) lives
 * here so a rename is a one-line change.
 */
export const APP_NAME = '101·Analytics'
export const APP_NAME_PLAIN = '101 Analytics'
export const APP_TAGLINE = 'Privacy-first analytics for the Stellar ecosystem'

/**
 * Claims shown in footers and help text. Each one must be true for what we
 * actually run. `REGION_CLAIM` stays null until a real EU deployment exists
 * (docs/DECISIONS.md, Q3). Phrases are not legal advice.
 */
export const PRIVACY_CLAIM = 'No tracking cookies. No IPs stored.'
/** Sign-in card: one cookie keeps you signed in; visitors of your sites get none. */
export const PRIVACY_CLAIM_SHORT = 'No tracking cookies. No IP stored.'
export const REGION_CLAIM: string | null = null
export const CONSENT_CLAIM =
  'No consent banner needed in the EU, UK and Switzerland.'
export const BUILT_BY = 'Designed and developed by node101'

export function footerClaim(): string {
  return [PRIVACY_CLAIM, REGION_CLAIM].filter(Boolean).join(' ')
}

/** Short pill text from the design. The wording is not legal advice. */
export const CONSENT_PILL = 'No consent banner in EU, UK, CH'

/** Where the docs live. Null until they exist (phase 2): the UI then shows a disabled Docs entry. */
export const DOCS_URL: string | null = null

/** Origin that serves the tracker. Mock default; override with VITE_TRACKER_ORIGIN. */
export const TRACKER_ORIGIN: string =
  import.meta.env.VITE_TRACKER_ORIGIN ?? 'https://analytics.node101.io'
export const TRACKER_VERSION: string =
  import.meta.env.VITE_TRACKER_VERSION ?? '1.0.0'
/** Placeholder SRI hash, used when no tracker build is found (mock mode). */
export const TRACKER_SRI_MOCK =
  'sha384-N3rXk8vQp0LwZ2bYtHf5uJmEoA7cD1gS9iTq4PzVyKxWnB6lRhCeUd3MaFj0OsGt'
/**
 * Real SRI hash of the built tracker. `vite.config.ts` reads it from
 * `packages/tracker/dist` (run `pnpm --filter @n101/tracker build` first).
 */
export const TRACKER_SRI: string =
  import.meta.env.VITE_TRACKER_SRI ?? TRACKER_SRI_MOCK
