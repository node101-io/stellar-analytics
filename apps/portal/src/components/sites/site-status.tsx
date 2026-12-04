import type { Site } from '@n101/schemas'
import { Pill } from '../ui/pill'

/** Status is a word plus a colour, never colour alone. */
export function SiteStatusPill({ status }: { status: Site['status'] }) {
  return status === 'verified' ? (
    <Pill variant="ok" dot>
      Verified
    </Pill>
  ) : (
    <Pill variant="warn" dot>
      Pending DNS
    </Pill>
  )
}
