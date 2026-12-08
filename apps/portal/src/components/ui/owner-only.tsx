import type { ReactNode } from 'react'
import { useSession } from '#/data/auth'

/** True for owners. The demo account and other members are read-only. */
export function useIsOwner(): boolean {
  return useSession()?.role === 'owner'
}

/**
 * Shows its children to owners only. Hiding is a courtesy: the service checks
 * the role again on every call that changes something.
 */
export function OwnerOnly({ children }: { children: ReactNode }) {
  return useIsOwner() ? <>{children}</> : null
}
