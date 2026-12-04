import { useNavigate } from '@tanstack/react-router'
import { useSites } from '#/data/queries'
import { DropdownSelect } from '../ui/dropdown'

/** Topbar menu to jump between sites (keeps the current page type). */
export function SiteSwitcher({
  siteId,
  to,
}: {
  siteId: string
  to: '/sites/$siteId' | '/sites/$siteId/events' | '/sites/$siteId/settings'
}) {
  const sites = useSites()
  const navigate = useNavigate()
  if (!sites.data || sites.data.length < 2) return null
  return (
    <DropdownSelect
      label="Site"
      icon="globe"
      value={siteId}
      onChange={(id) => void navigate({ to, params: { siteId: id } })}
      options={sites.data.map((s) => ({ value: s.id, label: s.domain }))}
    />
  )
}
