import type { Member, Role } from '@n101/schemas'
import { useId, useState } from 'react'
import { nameFromEmail } from '#/data/auth'
import {
  useChangeRole,
  useInviteMember,
  useLiveActions,
  useRemoveMember,
  useResendInvite,
} from '#/data/queries'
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
import { CopyButton } from '../ui/copy-button'
import { Input } from '../ui/field'
import { Icon } from '../icons'
import { Pill } from '../ui/pill'
import { RichSelect } from '../ui/rich-select'
import { Table, TBody, THead, Td, Th, Tr } from '../ui/table'
import { DemoNotice, ErrorNote, SettingsSection, errorText } from './section'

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
 * Team list and invite form. With the real service everything here happens:
 * an invite gives the owner a one-time link to send (no email is sent), roles
 * change, invites are resent or cancelled, members are removed. In the demo
 * the same buttons only show a "Demo:" note, as in phase 1. Only owners see the
 * controls; the service checks the role again on every call.
 */
export function TeamSection({
  members,
  canManage = true,
  currentUserId,
}: {
  members: Member[]
  canManage?: boolean
  currentUserId?: string
}) {
  const live = useLiveActions()
  const inviteMember = useInviteMember()
  const resend = useResendInvite()
  const changeRole = useChangeRole()
  const removeMember = useRemoveMember()
  const [extra, setExtra] = useState<Member[]>([])
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<Role>('member')
  const [error, setError] = useState<string | undefined>()
  const [removing, setRemoving] = useState<Member | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [link, setLink] = useState<{ email: string; url: string } | null>(null)
  const emailId = useId()
  const all = live ? members : [...members, ...extra]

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
    setProblem(null)
    if (live) {
      inviteMember.mutate(
        { email: value, role },
        {
          onSuccess: (r) => {
            setLink({ email: value, url: r.link })
            setNotice(null)
            setEmail('')
          },
          onError: (err) => setError(errorText(err)),
        },
      )
      return
    }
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

  const refused = { onError: (err: Error) => setProblem(errorText(err)) }

  function swapRole(m: Member) {
    if (!live) {
      setNotice(
        `Demo: ${m.name} keeps their role. Changing roles is not available in the preview.`,
      )
      return
    }
    setProblem(null)
    const next: Role = m.role === 'owner' ? 'member' : 'owner'
    changeRole.mutate(
      { memberId: m.id, role: next },
      {
        ...refused,
        onSuccess: () => {
          setLink(null)
          setNotice(
            `${m.name} is now ${next === 'owner' ? 'an owner' : 'a member'}.`,
          )
        },
      },
    )
  }

  function resendInvite(m: Member) {
    if (!live) {
      setNotice(`Demo: no invite was sent to ${m.email}.`)
      return
    }
    setProblem(null)
    resend.mutate(m.id, {
      ...refused,
      onSuccess: (r) => {
        setNotice(null)
        setLink({ email: m.email, url: r.link })
      },
    })
  }

  function confirmRemoval(m: Member | null) {
    if (!m) return
    if (!live) {
      setNotice(`Demo: ${m.name} was not changed. This is a preview.`)
      return
    }
    setProblem(null)
    removeMember.mutate(m.id, {
      ...refused,
      onSuccess: () => {
        setLink(null)
        setNotice(
          m.status === 'invited'
            ? `The invite for ${m.email} was cancelled.`
            : `${m.name} was removed from the team.`,
        )
      },
    })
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
                    {canManage ? (
                      <MenuRoot>
                        <MenuTrigger
                          aria-label={`Actions for ${m.name}`}
                          className="inline-flex size-[34px] cursor-pointer items-center justify-center rounded-sm border-0 bg-transparent text-muted-strong transition-[background,color,transform] duration-150 hover:bg-[#f1ece8] hover:text-brown active:scale-90 data-[state=open]:bg-[#f1ece8] data-[state=open]:text-brown"
                        >
                          <Icon name="more" size={18} />
                        </MenuTrigger>
                        <MenuContent align="end" width={232}>
                          {live && invited ? null : (
                            <MenuItem icon="user" onSelect={() => swapRole(m)}>
                              {m.role === 'owner'
                                ? 'Make member'
                                : 'Make owner'}
                            </MenuItem>
                          )}
                          {invited ? (
                            <MenuItem
                              icon="mail"
                              onSelect={() => resendInvite(m)}
                            >
                              {live ? 'New invite link' : 'Resend invite'}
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
                          {live && m.id === currentUserId ? null : (
                            <>
                              <MenuSeparator />
                              <MenuItem
                                danger
                                icon="trash"
                                onSelect={() => setRemoving(m)}
                              >
                                {invited ? 'Cancel invite' : 'Remove from team'}
                              </MenuItem>
                            </>
                          )}
                        </MenuContent>
                      </MenuRoot>
                    ) : null}
                  </Td>
                </Tr>
              )
            })}
          </TBody>
        </Table>
      </div>

      {canManage ? (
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
            <Button
              type="submit"
              className="h-11"
              loading={inviteMember.isPending}
            >
              {live ? 'Create invite link' : 'Send invite'}
            </Button>
          </div>
        </form>
      ) : (
        <p className="m-0 text-[13px] text-muted-strong">
          Only owners can invite people or change the team.
        </p>
      )}
      {link ? (
        <div
          role="status"
          className="animate-notice-in flex flex-col gap-2.5 rounded-md border border-data-border bg-data-card px-4 py-3 text-sm text-neutral-text"
        >
          <p className="m-0">
            Send this link to {link.email}. It works once and expires in 7 days.
            We do not send email, so it is yours to share.
          </p>
          <div className="flex items-center gap-2">
            <Input
              readOnly
              aria-label={`Invite link for ${link.email}`}
              value={link.url}
              onFocus={(e) => e.currentTarget.select()}
              className="font-mono text-[13px]"
            />
            <CopyButton text={link.url} label="Copy invite link" />
          </div>
        </div>
      ) : null}
      {notice ? <DemoNotice>{notice}</DemoNotice> : null}
      {problem ? <ErrorNote>{problem}</ErrorNote> : null}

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
            ? `The invite link stops working.${live ? '' : ' Preview only: in this demo nothing changes.'}`
            : `They lose access to every site in this organization straight away.${live ? '' : ' Preview only: in this demo nothing changes.'}`
        }
        actionLabel={
          removing?.status === 'invited' ? 'Cancel invite' : 'Remove'
        }
        onConfirm={() => confirmRemoval(removing)}
      />
    </SettingsSection>
  )
}
