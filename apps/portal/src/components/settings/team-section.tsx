import type { Member, Role } from '@n101/schemas'
import { useId, useState } from 'react'
import { nameFromEmail } from '#/data/session'
import { Button } from '../ui/button'
import { ConfirmDialog } from '../ui/dialog'
import { MenuContent, MenuItem, MenuRoot, MenuTrigger } from '../ui/dropdown'
import { Input, Select } from '../ui/field'
import { Icon } from '../icons'
import { Pill } from '../ui/pill'
import { Table, TBody, THead, Td, Th, Tr } from '../ui/table'
import { DemoNotice, SettingsSection } from './section'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const AVATARS = [
  ['#d7eaf1', '#17587d'],
  ['#ffebd0', '#8a4b00'],
  ['#e3f2ee', '#0f5c4a'],
  ['#f0ebe7', '#5f5347'],
] as const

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
 * page's list (not saved, no email is sent) and removal is a preview.
 */
export function TeamSection({ members }: { members: Member[] }) {
  const [extra, setExtra] = useState<Member[]>([])
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<Role>('member')
  const [error, setError] = useState<string | undefined>()
  const [removing, setRemoving] = useState<Member | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const emailId = useId()
  const roleId = useId()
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

  return (
    <SettingsSection
      id="invite"
      title="Team members"
      description="Owners manage members, erase data and delete sites. Members can view dashboards and events."
    >
      <div className="overflow-hidden rounded-[14px] border border-hairline">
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
                    <Pill variant={m.status === 'active' ? 'ok' : 'warn'}>
                      {m.status === 'active' ? 'Active' : 'Invited'}
                    </Pill>
                  </Td>
                  <Td>
                    <MenuRoot>
                      <MenuTrigger
                        aria-label={`Actions for ${m.name}`}
                        className="inline-flex size-[34px] cursor-pointer items-center justify-center rounded-sm border-0 bg-transparent text-muted-strong hover:bg-[#f1ece8] hover:text-brown"
                      >
                        <Icon name="more" size={18} />
                      </MenuTrigger>
                      <MenuContent align="end">
                        <MenuItem
                          onSelect={() =>
                            setNotice(
                              `Demo: changing roles is not available in the preview.`,
                            )
                          }
                        >
                          Change role
                        </MenuItem>
                        {m.role !== 'owner' ? (
                          <MenuItem danger onSelect={() => setRemoving(m)}>
                            Remove from team
                          </MenuItem>
                        ) : null}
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
          <div className="flex-[0_0_150px]">
            <label htmlFor={roleId} className="sr-only-clip">
              Role
            </label>
            <Select
              id={roleId}
              value={role}
              onChange={(e) => setRole(e.target.value as Role)}
            >
              <option value="member">Member</option>
              <option value="owner">Owner</option>
            </Select>
          </div>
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
        title={`Remove ${removing?.name ?? 'member'}?`}
        description="They lose access to every site in this organization. Preview only: in this demo nothing changes."
        actionLabel="Remove"
        onConfirm={() =>
          setNotice(
            `Demo: ${removing?.name ?? 'the member'} was not removed. This is a preview.`,
          )
        }
      />
    </SettingsSection>
  )
}
