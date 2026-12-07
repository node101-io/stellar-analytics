import type { Storage } from './storage.ts'
import { sha256Hex } from './visitor-key.ts'

/**
 * First start: create the one tenant whose API token the portal sends. Real
 * sign-up and sessions are post-MVP, so tenants are created out of band.
 * Returns true if it created one.
 */
export async function ensureFirstTenant(
  storage: Storage,
  opts: { token: string; name: string },
): Promise<boolean> {
  if ((await storage.tenantCount()) > 0) return false
  await storage.createTenant({
    id: 't_local',
    name: opts.name,
    tokenHash: await sha256Hex(opts.token),
    members: [
      {
        id: 'u_local',
        name: 'Local owner',
        email: 'owner@example.org',
        role: 'owner',
      },
    ],
  })
  return true
}
