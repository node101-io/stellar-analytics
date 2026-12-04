import type { Site } from '@n101/schemas'
import { useState } from 'react'
import { useVerifySite } from '#/data/queries'
import { SiteStatusPill } from '../sites/site-status'
import { ScriptTagBlock } from '../sites/script-tag-block'
import { Button } from '../ui/button'
import { ConfirmDialog } from '../ui/dialog'
import { CopyButton } from '../ui/copy-button'
import { Field, Select } from '../ui/field'
import { DemoNotice, SettingsSection } from './section'

interface SiteSectionProps {
  site: Site
  sites: Site[]
  onSelect: (siteId: string) => void
}

export function SiteSection({ site, sites, onSelect }: SiteSectionProps) {
  const verify = useVerifySite()
  const [regen, setRegen] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  return (
    <SettingsSection
      title="Site"
      description="Domain, site key and the script tag for the site you are editing."
    >
      <Field label="Site">
        {({ id }) => (
          <Select
            id={id}
            value={site.id}
            onChange={(e) => onSelect(e.target.value)}
          >
            {sites.map((s) => (
              <option key={s.id} value={s.id}>
                {s.domain}
                {s.status === 'pending' ? ' (pending)' : ''}
              </option>
            ))}
          </Select>
        )}
      </Field>

      <div>
        <div className="mb-1.5 text-[13px] font-medium">Domain</div>
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-mono text-[15px]">{site.domain}</span>
          <SiteStatusPill status={site.status} />
          <Button
            variant="secondary"
            size="sm"
            icon="refresh"
            className="ml-auto"
            disabled={verify.isPending}
            onClick={() => verify.mutate(site.id)}
          >
            {verify.isPending ? 'Checking…' : 'Re-verify'}
          </Button>
        </div>
        {verify.isSuccess ? (
          <p role="status" className="mt-2 text-[13px] text-muted-strong">
            {verify.data.status === 'verified'
              ? 'The DNS record was found.'
              : 'The DNS record was not found yet. Check again in a few minutes.'}
          </p>
        ) : null}
        {verify.isError ? (
          <p role="alert" className="mt-2 text-[13px] text-danger">
            The check failed. Try again.
          </p>
        ) : null}
      </div>

      <div>
        <div className="mb-1.5 text-[13px] font-medium">Site key</div>
        <div className="flex items-center gap-3">
          <span className="font-mono text-[15px]">{site.key}</span>
          <CopyButton text={site.key} label="Copy site key" />
        </div>
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between gap-3">
          <span className="text-[13px] font-medium">Script tag</span>
          <Button
            variant="secondary"
            size="sm"
            icon="refresh"
            onClick={() => setRegen(true)}
          >
            Regenerate
          </Button>
        </div>
        <ScriptTagBlock site={site} />
        <p className="mt-1.5 text-[13px] text-muted-strong">
          Regenerating gives you a fresh tag. Update it on your site afterwards.
        </p>
        {notice ? (
          <div className="mt-3">
            <DemoNotice>{notice}</DemoNotice>
          </div>
        ) : null}
      </div>
      <ConfirmDialog
        open={regen}
        onOpenChange={setRegen}
        danger={false}
        title="Regenerate the script tag?"
        description="A new tag stops the current one from reporting once you replace it on your site. Preview only: in this demo nothing changes."
        actionLabel="Regenerate"
        onConfirm={() =>
          setNotice(
            'Demo: nothing was regenerated. With the real service this would issue a new tag for you to paste.',
          )
        }
      />
    </SettingsSection>
  )
}
