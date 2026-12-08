import { verifyRecord } from '@n101/schemas'
import { Resolver } from 'node:dns/promises'
import type { SiteRecord } from './storage.ts'
import type { DomainVerifier } from './verifier.ts'

/** Returns the TXT records of a name, each as the list of chunks DNS split it into. */
export type ResolveTxt = (name: string) => Promise<string[][]>

const defaultResolver = new Resolver({ timeout: 4000, tries: 2 })

/**
 * Real ownership check: the tenant publishes
 *
 *   _node101-verify.<domain>   TXT   node101-verify=<token>
 *
 * and the site counts as verified once that exact value is visible in DNS.
 * "Not found", "no data" and timeouts all mean "not verified yet".
 */
export function dnsVerifier(
  resolveTxt: ResolveTxt = (name) => defaultResolver.resolveTxt(name),
): DomainVerifier {
  return {
    mode: 'dns (checks the _node101-verify TXT record)',
    async check(site: SiteRecord) {
      const record = verifyRecord(site.domain, site.verificationToken)
      try {
        const answers = await resolveTxt(record.name)
        // A long TXT value arrives in several chunks: join them back.
        return answers.some((chunks) => chunks.join('').trim() === record.value)
      } catch {
        return false
      }
    },
  }
}

const isLocalhost = (domain: string) =>
  domain === 'localhost' || domain.endsWith('.localhost')

/**
 * `*.localhost` names can never have public DNS records, so a local demo could
 * not finish otherwise. This wrapper accepts only those names and defers to the
 * real check for everything else. Never enable it in production.
 */
export function allowLocalhost(inner: DomainVerifier): DomainVerifier {
  return {
    mode: `${inner.mode}, plus *.localhost accepted without DNS`,
    check: async (site) => isLocalhost(site.domain) || inner.check(site),
  }
}
