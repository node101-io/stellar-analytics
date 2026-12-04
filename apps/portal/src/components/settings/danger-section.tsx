import type { Site } from '@n101/schemas'
import { useState } from 'react'
import { Button } from '../ui/button'
import { ConfirmDialog } from '../ui/dialog'
import { DemoNotice, SettingsSection } from './section'

/** Delete site / delete organization. Preview only: nothing is deleted in phase 1. */
export function DangerSection({
  site,
  orgName,
}: {
  site: Site
  orgName: string
}) {
  const [open, setOpen] = useState<'site' | 'org' | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  return (
    <SettingsSection
      danger
      title="Danger zone"
      description="These actions are permanent."
    >
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#f0d5c8] pb-5">
        <div className="min-w-[260px] flex-[1_1_260px]">
          <div className="font-semibold">Delete this site</div>
          <div className="text-sm text-muted-strong">
            Removes {site.domain} and all of its data. The script tag stops
            reporting.
          </div>
        </div>
        <Button variant="danger" onClick={() => setOpen('site')}>
          Delete site
        </Button>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-[260px] flex-[1_1_260px]">
          <div className="font-semibold">Delete organization</div>
          <div className="text-sm text-muted-strong">
            Removes {orgName}, every site, every member and all stored data.
          </div>
        </div>
        <Button variant="danger" onClick={() => setOpen('org')}>
          Delete organization
        </Button>
      </div>
      {notice ? <DemoNotice>{notice}</DemoNotice> : null}

      <ConfirmDialog
        open={open === 'site'}
        onOpenChange={(o) => !o && setOpen(null)}
        title={`Delete ${site.domain}?`}
        description="The site and all of its data would be removed permanently. Preview only: in this demo nothing is deleted."
        confirmText={site.domain}
        actionLabel="Delete site"
        onConfirm={() => setNotice(`Demo: ${site.domain} was not deleted.`)}
      />
      <ConfirmDialog
        open={open === 'org'}
        onOpenChange={(o) => !o && setOpen(null)}
        title={`Delete ${orgName}?`}
        description="Every site, member and all stored data would be removed permanently. Preview only: in this demo nothing is deleted."
        confirmText={orgName}
        actionLabel="Delete organization"
        onConfirm={() => setNotice(`Demo: ${orgName} was not deleted.`)}
      />
    </SettingsSection>
  )
}
