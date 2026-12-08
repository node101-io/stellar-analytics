import type { Site } from '@n101/schemas'
import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { authClient } from '#/data/auth'
import {
  useDeleteOrganization,
  useDeleteSite,
  useLiveActions,
} from '#/data/queries'
import { Button } from '../ui/button'
import { ConfirmDialog } from '../ui/dialog'
import { DemoNotice, ErrorNote, SettingsSection, errorText } from './section'

/** Delete site / delete organization. Both ask for the name to be typed, and the service checks it again. */
export function DangerSection({
  site,
  orgName,
}: {
  site: Site
  orgName: string
}) {
  const [open, setOpen] = useState<'site' | 'org' | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const live = useLiveActions()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const deleteSite = useDeleteSite()
  const deleteOrg = useDeleteOrganization()
  return (
    <SettingsSection
      danger
      title="Danger zone"
      description="These actions are permanent."
    >
      <div className="flex flex-col gap-4 border-b border-[#f0d5c8] pb-6">
        <div className="eyebrow">
          Site <span aria-hidden>·</span>{' '}
          <span className="font-mono normal-case">{site.domain}</span>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-[260px] flex-[1_1_260px]">
            <div className="font-semibold">
              Delete <span className="font-mono">{site.domain}</span>
            </div>
            <div className="text-sm text-muted-strong">
              Removes this site and all of its data. The script tag stops
              reporting. Other sites are not touched.
            </div>
          </div>
          <Button variant="danger" onClick={() => setOpen('site')}>
            Delete site
          </Button>
        </div>
      </div>
      <div className="flex flex-col gap-4">
        <div className="eyebrow">
          Organization <span aria-hidden>·</span> {orgName}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-[260px] flex-[1_1_260px]">
            <div className="font-semibold">Delete {orgName}</div>
            <div className="text-sm text-muted-strong">
              Removes every site, every member and all stored data. This is not
              about the site above.
            </div>
          </div>
          <Button variant="danger" onClick={() => setOpen('org')}>
            Delete organization
          </Button>
        </div>
      </div>
      {notice ? <DemoNotice>{notice}</DemoNotice> : null}
      {deleteSite.isError ? (
        <ErrorNote>{errorText(deleteSite.error)}</ErrorNote>
      ) : null}
      {deleteOrg.isError ? (
        <ErrorNote>{errorText(deleteOrg.error)}</ErrorNote>
      ) : null}

      <ConfirmDialog
        open={open === 'site'}
        onOpenChange={(o) => !o && setOpen(null)}
        title={`Delete ${site.domain}?`}
        description={`The site and all of its data will be removed permanently.${live ? '' : ' Preview only: in this demo nothing is deleted.'}`}
        confirmText={site.domain}
        actionLabel="Delete site"
        onConfirm={() => {
          if (!live) {
            setNotice(`Demo: ${site.domain} was not deleted.`)
            return
          }
          // mutateAsync, not mutate with callbacks: once the site is gone this
          // page re-renders as "not found" and unmounts this component, and
          // callbacks given to mutate() are dropped when that happens.
          void deleteSite
            .mutateAsync({ siteId: site.id, confirm: site.domain })
            .then(() => navigate({ to: '/sites' }))
            .catch(() => undefined) // the error is shown from the mutation state
        }}
      />
      <ConfirmDialog
        open={open === 'org'}
        onOpenChange={(o) => !o && setOpen(null)}
        title={`Delete ${orgName}?`}
        description={`Every site, member and all stored data will be removed permanently.${live ? ' You will be signed out.' : ' Preview only: in this demo nothing is deleted.'}`}
        confirmText={orgName}
        actionLabel="Delete organization"
        onConfirm={() => {
          if (!live) {
            setNotice(`Demo: ${orgName} was not deleted.`)
            return
          }
          void deleteOrg
            .mutateAsync(orgName)
            .then(() =>
              // The account is gone: drop the session and everything cached.
              authClient.logout().finally(() => {
                queryClient.clear()
                void navigate({ to: '/login' })
              }),
            )
            .catch(() => undefined) // the error is shown from the mutation state
        }}
      />
    </SettingsSection>
  )
}
