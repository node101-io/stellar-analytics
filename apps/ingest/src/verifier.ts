import type { SiteRecord } from './storage.ts'

/** Domain ownership check. The real one is `dnsVerifier` (dns-verifier.ts). */
export interface DomainVerifier {
  readonly mode: string
  check: (site: SiteRecord) => Promise<boolean>
}

/**
 * Accepts every domain, only when asked for explicitly (VERIFY_MODE=dev). It
 * proves nothing about the domain, and the server says so at startup and on
 * /health. Used by most tests. Never use it for real tenants.
 */
export const devVerifier: DomainVerifier = {
  mode: 'dev (accepts every domain, no DNS lookup)',
  check: async () => true,
}
