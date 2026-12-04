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
export const PRIVACY_CLAIM = 'No cookies. No IPs stored.'
export const REGION_CLAIM: string | null = null
export const CONSENT_CLAIM =
  'No consent banner needed in the EU, UK and Switzerland.'
export const BUILT_BY = 'Designed and developed by node101'

export function footerClaim(): string {
  return [PRIVACY_CLAIM, REGION_CLAIM].filter(Boolean).join(' ')
}
