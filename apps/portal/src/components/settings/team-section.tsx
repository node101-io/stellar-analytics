import type { Member, Role } from '@n101/schemas'
import { useId, useState } from 'react'
import { nameFromEmail } from '#/data/session'
import { copyToClipboard } from '#/lib/clipboard'
import { Button } from '../ui/button'
import { ConfirmDialog } from '../ui/dialog'
import {
  MenuContent,
  MenuItem,
  MenuRoot,
  MenuSeparator,
  MenuTrigger,
} from '../ui/dropdown'
import { Input } from '../ui/field'
import { Icon } from '../icons'
import { Pill } from '../ui/pill'
import { RichSelect } from '../ui/rich-select'
import { Table, TBody, THead, Td, Th, Tr } from '../ui/table'
import { DemoNotice, SettingsSection } from './section'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const AVATARS = [
  ['#d7eaf1', '#17587d'],
  ['#ffebd0', '#8a4b00'],
  ['#e3f2ee', '#0f5c4a'],
  ['#f0ebe7', '#5f5347'],
] as const

const ROLE_OPTIONS: Array<{ value: Role; label: string; description: string }> =
  [
    {
      value: 'member',
      label: 'Member',
      description: 'Views dashboards and events.',
    },
    {
      value: 'owner',
      label: 'Owner',
      description: 'Also manages members, erases data and deletes sites.',
    },
  ]

function initials(name: string): string {
  return name
    .split(/\s+/)
    .map((w) => w.charAt(0))
    .join('')
    .slice(0, 2)
    .toUpperCase()
}

/**
 * Team list and invite form. UI only in phase 1: invites are added to this
 * page's list (not saved, no email is sent); role changes, resending and
 * removal are previews. Copy email really copies.
 */
export function TeamSection({ members }: { members: Member[] }) {
  const [extra, setExtra] = useState<Member[]>([])
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<Role>('member')
  const [error, setError] = useState<string | undefined>()
  const [removing, setRemoving] = useState<Member | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const emailId = useId()
  const all = [...members, ...extra]

  function invite(e: React.FormEvent) {
    e.preventDefault()
    const value = email.trim().toLowerCase()
    if (!EMAIL_RE.test(value)) {
      setError('Enter a valid email address.')
      return
    }
    if (all.some((m) => m.email.toLowerCase() === value)) {
      setError('That person is already on the team.')
      return
    }
    setError(undefined)
    setExtra((x) => [
      ...x,
      {
        id: `u_${value}`,
        name: nameFromEmail(value),
        email: value,
        role,
        status: 'invited',
      },
    ])
    setNotice(
      `Demo: ${value} was added as invited. No email is sent and nothing is saved.`,
    )
    setEmail('')
  }

  const roleLabel =
    ROLE_OPTIONS.find((r) => r.value === role)?.label ?? 'Member'

  return (
    <SettingsSection
      id="invite"
      title="Team members"
      description="Owners manage members, erase data and delete sites. Members can view dashboards and events."
    >
      <div className="rounded-[14px] border border-hairline">
        <Table label="Team member list">
          <THead>
            <Tr>
              <Th>Member</Th>
              <Th>Role</Th>
              <Th>Status</Th>
              <Th className="w-px">
                <span className="sr-only-clip">Actions</span>
              </Th>
            </Tr>
          </THead>
          <TBody>
            {all.map((m, i) => {
              const [bg, fg] = AVATARS[i % AVATARS.length] ?? AVATARS[0]
              const invited = m.status === 'invited'
              return (
                <Tr key={m.id}>
                  <Td>
                    <div className="flex items-center gap-3">
                      <span
                        aria-hidden
                        className="flex size-9 flex-none items-center justify-center rounded-full text-[13px] font-semibold"
                        style={{ background: bg, color: fg }}
                      >
                        {initials(m.name)}
                      </span>
                      <div className="min-w-0">
                        <div className="font-medium">{m.name}</div>
                        <div className="text-[13px] text-muted-strong">
                          {m.email}
                        </div>
                      </div>
                    </div>
                  </Td>
                  <Td>
                    <Pill variant={m.role === 'owner' ? 'dark' : 'neutral'}>
                      {m.role === 'owner' ? 'Owner' : 'Member'}
                    </Pill>
                  </Td>
                  <Td>
                    <Pill variant={invited ? 'warn' : 'ok'}>
                      {invited ? 'Invited' : 'Active'}
                    </Pill>
                  </Td>
                  <Td>
                    <MenuRoot>
                      <MenuTrigger
                        aria-label={`Actions for ${m.name}`}
                        className="inline-flex size-[34px] cursor-pointer items-center justify-center rounded-sm border-0 bg-transparent text-muted-strong transition-[background,color,transform] duration-150 hover:bg-[#f1ece8] hover:text-brown active:scale-90 data-[state=open]:bg-[#f1ece8] data-[state=open]:text-brown"
                      >
                        <Icon name="more" size={18} />
                      </MenuTrigger>
                      <MenuContent align="end" width={232}>
                        <MenuItem
                          icon="user"
                          onSelect={() =>
                            setNotice(
                              `Demo: ${m.name} keeps their role. Changing roles is not available in the preview.`,
                            )
                          }
                        >
                          {m.role === 'owner' ? 'Make member' : 'Make owner'}
                        </MenuItem>
                        {invited ? (
                          <MenuItem
                            icon="mail"
                            onSelect={() =>
                              setNotice(
                                `Demo: no invite was sent to ${m.email}.`,
                              )
                            }
                          >
                            Resend invite
                          </MenuItem>
                        ) : null}
                        <MenuItem
                          icon="copy"
                          onSelect={() => {
                            void copyToClipboard(m.email).then((ok) =>
                              setNotice(
                                ok
                                  ? `Copied ${m.email}.`
                                  : 'Could not copy. Select the address and copy it by hand.',
                              ),
                            )
                          }}
                        >
                          Copy email
                        </MenuItem>
                        <MenuSeparator />
                        <MenuItem
                          danger
                          icon="trash"
                          onSelect={() => setRemoving(m)}
                        >
                          {invited ? 'Cancel invite' : 'Remove from team'}
                        </MenuItem>
                      </MenuContent>
                    </MenuRoot>
                  </Td>
                </Tr>
              )
            })}
          </TBody>
        </Table>
      </div>

      <form noValidate onSubmit={invite}>
        <div className="mb-1.5 text-[13px] font-medium">Invite by email</div>
        <div className="flex flex-wrap items-start gap-3">
          <div className="min-w-[220px] flex-[1_1_220px]">
            <label htmlFor={emailId} className="sr-only-clip">
              Email address
            </label>
            <Input
              id={emailId}
              type="email"
              placeholder="name@project.org"
              autoComplete="off"
              value={email}
              aria-invalid={Boolean(error)}
              onChange={(e) => setEmail(e.target.value)}
            />
            {error ? (
              <p role="alert" className="mt-1.5 text-[13px] text-danger">
                {error}
              </p>
            ) : null}
          </div>
          <RichSelect
            className="flex-[0_0_150px]"
            label="Role"
            hideLabel
            value={role}
            onChange={setRole}
            align="end"
            menuWidth={300}
            trigger={<span>{roleLabel}</span>}
            options={ROLE_OPTIONS.map((r) => ({
              value: r.value,
              top: true,
              content: (
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{r.label}</span>
                  <span className="mt-0.5 block text-[12.5px] leading-[1.4] text-muted-strong">
                    {r.description}
                  </span>
                </span>
              ),
            }))}
          />
          <Button type="submit" className="h-11">
            Send invite
          </Button>
        </div>
      </form>
      {notice ? <DemoNotice>{notice}</DemoNotice> : null}

      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(o) => {
          if (!o) setRemoving(null)
        }}
        title={
          removing?.status === 'invited'
            ? `Cancel the invite for ${removing.email}?`
            : `Remove ${removing?.name ?? 'member'}?`
        }
        description={
          removing?.status === 'invited'
            ? 'The invite link stops working. Preview only: in this demo nothing changes.'
            : 'They lose access to every site in this organization. Preview only: in this demo nothing changes.'
        }
        actionLabel={
          removing?.status === 'invited' ? 'Cancel invite' : 'Remove'
        }
        onConfirm={() =>
          setNotice(
            `Demo: ${removing?.name ?? 'the member'} was not changed. This is a preview.`,
          )
        }
      />
    </SettingsSection>
  )
}
