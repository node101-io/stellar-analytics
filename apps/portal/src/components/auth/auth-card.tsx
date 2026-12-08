import type { AuthStepResponse, Session } from '@n101/schemas'
import { useId, useState } from 'react'
import type { AuthClient } from '#/data/auth'
import { PRIVACY_CLAIM_SHORT } from '#/config'
import { cn } from '#/lib/cn'
import { copyToClipboard } from '#/lib/clipboard'
import { Button } from '../ui/button'
import { Field, Input } from '../ui/field'
import { Segmented } from '../ui/segmented'
import { Icon } from '../icons'

export type AuthMode = 'login' | 'signup' | 'join'

export interface AuthResult {
  mode: AuthMode
  email: string
  org?: string
  session?: Session
}

export interface InviteContext {
  token: string
  email: string
  org: string
}

interface AuthCardProps {
  mode: AuthMode
  onModeChange: (mode: 'login' | 'signup') => void
  onComplete: (result: AuthResult) => void
  auth: AuthClient
  /** Only with mode "join": who invited this person, and the one-time token. */
  invite?: InviteContext
  /** Show the "Try the demo" button (log in and create account only). */
  demo?: boolean
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

type Stage = 'credentials' | 'code' | 'setup' | 'recovery'

function StepDots({ step }: { step: 1 | 2 }) {
  return (
    <span aria-hidden className="flex gap-1">
      <span className="h-1 w-[18px] rounded-sm bg-brown" />
      <span
        className={cn(
          'h-1 w-[18px] rounded-sm',
          step === 2 ? 'bg-brown' : 'bg-line',
        )}
      />
    </span>
  )
}

const messageOf = (err: unknown) =>
  err instanceof Error ? err.message : 'Something went wrong. Try again.'

/** `JBSWY3DPEHPK3PXP` -> `JBSW Y3DP EHPK 3PXP`, easier to read and type. */
const groups = (secret: string) => secret.replace(/(.{4})/g, '$1 ').trim()

/**
 * The sign-in card from the design: credentials, then an authenticator code.
 * Signing up and joining by invite add the one-time setup of the authenticator
 * app and the recovery codes. The calls go through an `AuthClient`; the demo
 * one checks nothing and accepts any six digits.
 */
export function AuthCard({
  mode,
  onModeChange,
  onComplete,
  auth,
  invite,
  demo: demoButton = false,
}: AuthCardProps) {
  const [stage, setStage] = useState<Stage>('credentials')
  const [org, setOrg] = useState('')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [useRecovery, setUseRecovery] = useState(false)
  const [recovery, setRecovery] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [challenge, setChallenge] = useState('')
  const [setup, setSetup] = useState<{ secret: string; uri: string } | null>(
    null,
  )
  const [codes, setCodes] = useState<string[]>([])
  const [finished, setFinished] = useState<Session | null>(null)
  const [saved, setSaved] = useState(false)
  const [copied, setCopied] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [demoBusy, setDemoBusy] = useState(false)
  const [demoError, setDemoError] = useState<string | null>(null)
  const headingId = useId()
  const signup = mode === 'signup'
  const join = mode === 'join'
  const demo = auth.kind === 'mock'
  const accountEmail = join ? (invite?.email ?? '') : email.trim()

  function reset() {
    setStage('credentials')
    setCode('')
    setRecovery('')
    setUseRecovery(false)
    setErrors({})
    setChallenge('')
    setSetup(null)
  }

  function switchMode(next: 'login' | 'signup') {
    reset()
    onModeChange(next)
  }

  function enterStage(step: AuthStepResponse) {
    setChallenge(step.challenge)
    setErrors({})
    setCode('')
    if (step.step === 'totp-setup') {
      setSetup({ secret: step.secret, uri: step.otpauthUri })
      setStage('setup')
    } else {
      setStage('code')
    }
  }

  async function submitCredentials(e: React.FormEvent) {
    e.preventDefault()
    const next: Record<string, string> = {}
    if (signup && !org.trim())
      next.org = 'Enter your project or organization name.'
    if (join && !name.trim()) next.name = 'Enter your name.'
    if (!join && !EMAIL_RE.test(email.trim()))
      next.email = 'Enter a valid email address.'
    if (signup || join ? password.length < 12 : password.length === 0) {
      next.password =
        signup || join ? 'Use at least 12 characters.' : 'Enter your password.'
    }
    setErrors(next)
    if (Object.keys(next).length > 0) return
    setBusy(true)
    try {
      const step = join
        ? await auth.acceptInvite({
            token: invite?.token ?? '',
            name: name.trim(),
            password,
          })
        : signup
          ? await auth.signup({
              org: org.trim(),
              email: email.trim(),
              password,
            })
          : await auth.login({ email: email.trim(), password })
      enterStage(step)
    } catch (err) {
      setErrors({ form: messageOf(err) })
    } finally {
      setBusy(false)
    }
  }

  function done(session: Session) {
    onComplete({
      mode,
      email: accountEmail,
      ...(signup ? { org: org.trim() } : {}),
      session,
    })
  }

  async function submitCode(e: React.FormEvent) {
    e.preventDefault()
    const pattern = useRecovery ? /^[a-z2-7]{5}-[a-z2-7]{5}$/i : /^\d{6}$/
    const value = (useRecovery ? recovery : code).trim()
    if (!pattern.test(value)) {
      setErrors({
        code: useRecovery
          ? 'Enter a recovery code like abcde-fghij.'
          : 'Enter the 6-digit code from your authenticator app.',
      })
      return
    }
    setErrors({})
    setBusy(true)
    try {
      const session = await auth.loginTotp({
        challenge,
        ...(useRecovery ? { recoveryCode: value } : { code: value }),
      })
      done(session)
    } catch (err) {
      setErrors({ code: messageOf(err) })
    } finally {
      setBusy(false)
    }
  }

  async function submitSetup(e: React.FormEvent) {
    e.preventDefault()
    if (!/^\d{6}$/.test(code)) {
      setErrors({ code: 'Enter the 6-digit code from your authenticator app.' })
      return
    }
    setErrors({})
    setBusy(true)
    try {
      const result = await auth.enroll({ challenge, code })
      if (result.recoveryCodes.length === 0) {
        done(result.session)
      } else {
        setCodes(result.recoveryCodes)
        setFinished(result.session)
        setStage('recovery')
      }
    } catch (err) {
      setErrors({ code: messageOf(err) })
    } finally {
      setBusy(false)
    }
  }

  /** One click into the read-only demo account (no password, no code). */
  async function tryDemo() {
    setDemoError(null)
    setDemoBusy(true)
    try {
      const session = await auth.demoLogin()
      onComplete({ mode: 'login', email: session.user.email, session })
    } catch (err) {
      setDemoError(messageOf(err))
    } finally {
      setDemoBusy(false)
    }
  }

  async function copy(label: string, text: string) {
    const ok = await copyToClipboard(text)
    setCopied(ok ? label : null)
    window.setTimeout(() => setCopied(null), 2000)
  }

  const heading = (title: string, body: string) => (
    <div className="flex flex-col gap-1.5">
      <h2
        id={headingId}
        className="text-[28px] leading-[1.15] font-medium tracking-[-0.7px]"
      >
        {title}
      </h2>
      <p className="text-[15px] text-muted-strong">{body}</p>
    </div>
  )

  const formError = errors.form ? (
    <p role="alert" className="text-[13px] text-danger">
      {errors.form}
    </p>
  ) : null

  return (
    <div className="flex w-full max-w-[460px] flex-col gap-6 rounded-xl border border-brown/[0.06] bg-white p-9 shadow-[0_20px_50px_rgba(43,20,8,0.06)]">
      {join ? null : (
        <Segmented
          label="Account"
          value={mode}
          onChange={switchMode}
          className="flex w-full"
          options={[
            { value: 'login', label: 'Log in' },
            { value: 'signup', label: 'Create account' },
          ]}
        />
      )}

      {stage === 'credentials' ? (
        <form
          key="credentials"
          noValidate
          onSubmit={(e) => void submitCredentials(e)}
          aria-labelledby={headingId}
          className="flex animate-slide-in flex-col gap-[22px]"
        >
          {heading(
            join
              ? `Join ${invite?.org ?? 'the team'}.`
              : signup
                ? 'Create your account.'
                : 'Welcome back.',
            join
              ? 'Choose a name and a password. Next, set up two-factor sign-in.'
              : signup
                ? 'Free for every Stellar project. Takes about a minute.'
                : 'Log in to see how your sites are doing.',
          )}
          <div className="flex flex-col gap-4">
            {signup ? (
              <Field label="Project or organization" error={errors.org}>
                {({ id, describedBy }) => (
                  <Input
                    id={id}
                    aria-describedby={describedBy}
                    aria-invalid={Boolean(errors.org)}
                    autoComplete="organization"
                    placeholder="Aquila Finance"
                    value={org}
                    onChange={(e) => setOrg(e.target.value)}
                  />
                )}
              </Field>
            ) : null}
            {join ? (
              <>
                <Field label="Email">
                  {({ id }) => (
                    <Input
                      id={id}
                      type="email"
                      readOnly
                      value={invite?.email ?? ''}
                      className="bg-panel"
                    />
                  )}
                </Field>
                <Field label="Your name" error={errors.name}>
                  {({ id, describedBy }) => (
                    <Input
                      id={id}
                      aria-describedby={describedBy}
                      aria-invalid={Boolean(errors.name)}
                      autoComplete="name"
                      placeholder="Ada Lovelace"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                    />
                  )}
                </Field>
              </>
            ) : (
              <Field label="Email" error={errors.email}>
                {({ id, describedBy }) => (
                  <Input
                    id={id}
                    type="email"
                    aria-describedby={describedBy}
                    aria-invalid={Boolean(errors.email)}
                    autoComplete="email"
                    placeholder="you@project.org"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                )}
              </Field>
            )}
            <Field label="Password" error={errors.password}>
              {({ id, describedBy }) => (
                <Input
                  id={id}
                  type="password"
                  aria-describedby={describedBy}
                  aria-invalid={Boolean(errors.password)}
                  autoComplete={
                    signup || join ? 'new-password' : 'current-password'
                  }
                  placeholder="At least 12 characters"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              )}
            </Field>
            {formError}
            <Button
              type="submit"
              loading={busy}
              className="mt-1 h-[46px] w-full"
            >
              Continue
              <Icon name="arrowRight" size={16} />
            </Button>
          </div>
          <div className="flex items-center gap-2.5 text-[13px] text-muted-strong">
            <StepDots step={1} />
            Step 1 of 2. Next, your authenticator code.
          </div>
        </form>
      ) : null}

      {stage === 'code' ? (
        <form
          key="code"
          noValidate
          onSubmit={(e) => void submitCode(e)}
          aria-labelledby={headingId}
          className="flex animate-slide-in flex-col gap-[22px]"
        >
          {heading(
            'Enter your code.',
            useRecovery
              ? 'Use one of the recovery codes you saved when you set up two-factor. Each works once.'
              : 'Open your authenticator app and enter the current 6-digit code.',
          )}
          <Field
            label={useRecovery ? 'Recovery code' : '6-digit code'}
            error={errors.code}
            {...(demo ? { help: 'Demo: any 6 digits work.' } : {})}
          >
            {({ id, describedBy }) =>
              useRecovery ? (
                <Input
                  id={id}
                  aria-describedby={describedBy}
                  aria-invalid={Boolean(errors.code)}
                  autoComplete="off"
                  autoFocus
                  placeholder="abcde-fghij"
                  className="h-14 text-center font-mono text-lg tracking-[0.1em]"
                  value={recovery}
                  onChange={(e) => setRecovery(e.target.value)}
                />
              ) : (
                <input
                  id={id}
                  aria-describedby={describedBy}
                  aria-invalid={Boolean(errors.code)}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  autoFocus
                  maxLength={6}
                  placeholder="000000"
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                  className="block h-14 w-full rounded-md border border-input-border bg-white px-3.5 text-center font-mono text-2xl tracking-[0.5em] placeholder:text-muted hover:border-muted-strong"
                />
              )
            }
          </Field>
          {demo ? null : (
            <button
              type="button"
              onClick={() => {
                setUseRecovery((v) => !v)
                setErrors({})
              }}
              className="cursor-pointer self-start border-0 bg-transparent p-0 text-[13px] text-muted-strong underline hover:text-brown"
            >
              {useRecovery
                ? 'Use the code from my app instead'
                : 'Lost your phone? Use a recovery code'}
            </button>
          )}
          <div className="flex gap-2.5">
            <Button variant="secondary" className="h-[46px]" onClick={reset}>
              Back
            </Button>
            <Button type="submit" loading={busy} className="h-[46px] flex-1">
              Log in
              <Icon name="arrowRight" size={16} />
            </Button>
          </div>
          <div className="flex items-center gap-2.5 text-[13px] text-muted-strong">
            <StepDots step={2} />
            Step 2 of 2.
          </div>
        </form>
      ) : null}

      {stage === 'setup' && setup ? (
        <form
          key="setup"
          noValidate
          onSubmit={(e) => void submitSetup(e)}
          aria-labelledby={headingId}
          className="flex animate-slide-in flex-col gap-[22px]"
        >
          {heading(
            'Set up two-factor.',
            demo
              ? 'Scan the QR code with an authenticator app, then enter the 6-digit code.'
              : 'Add this key to an authenticator app (1Password, Authy, Google Authenticator), then enter the 6-digit code it shows.',
          )}
          <div className="flex items-center gap-[18px] rounded-lg border border-hairline bg-panel p-4">
            {demo ? (
              <div className="flex size-28 flex-none items-center justify-center rounded-md border-[1.5px] border-dashed border-input-border text-center text-xs text-muted-strong">
                QR code
                <br />
                placeholder
              </div>
            ) : null}
            <div className="min-w-0">
              <div className="eyebrow">
                {demo ? 'Or enter this key' : 'Your key'}
              </div>
              <div className="mt-1.5 font-mono text-sm tracking-[0.04em] break-all">
                {groups(setup.secret)}
              </div>
              {demo ? null : (
                <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-[13px]">
                  <button
                    type="button"
                    onClick={() => void copy('key', setup.secret)}
                    className="cursor-pointer border-0 bg-transparent p-0 text-muted-strong underline hover:text-brown"
                  >
                    {copied === 'key' ? 'Copied' : 'Copy key'}
                  </button>
                  <a
                    href={setup.uri}
                    className="text-muted-strong underline hover:text-brown"
                  >
                    Open in authenticator app
                  </a>
                </div>
              )}
            </div>
          </div>
          <Field
            label="6-digit code"
            error={errors.code}
            {...(demo ? { help: 'Demo: any 6 digits work.' } : {})}
          >
            {({ id, describedBy }) => (
              <input
                id={id}
                aria-describedby={describedBy}
                aria-invalid={Boolean(errors.code)}
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="000000"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                className="block h-14 w-full rounded-md border border-input-border bg-white px-3.5 text-center font-mono text-2xl tracking-[0.5em] placeholder:text-muted hover:border-muted-strong"
              />
            )}
          </Field>
          <div className="flex gap-2.5">
            <Button variant="secondary" className="h-[46px]" onClick={reset}>
              Back
            </Button>
            <Button type="submit" loading={busy} className="h-[46px] flex-1">
              {join ? 'Join team' : signup ? 'Create account' : 'Finish setup'}
              <Icon name="arrowRight" size={16} />
            </Button>
          </div>
          <div className="flex items-center gap-2.5 text-[13px] text-muted-strong">
            <StepDots step={2} />
            Step 2 of 2.
          </div>
        </form>
      ) : null}

      {stage === 'recovery' ? (
        <section
          key="recovery"
          aria-labelledby={headingId}
          className="flex animate-slide-in flex-col gap-[22px]"
        >
          {heading(
            'Save your recovery codes.',
            'If you lose your phone, each code signs you in once. They are shown only now, so keep them somewhere safe, such as a password manager.',
          )}
          <ul
            aria-label="Recovery codes"
            className="m-0 grid list-none grid-cols-2 gap-x-6 gap-y-2 rounded-lg border border-hairline bg-panel p-4 font-mono text-[15px]"
          >
            {codes.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => void copy('codes', codes.join('\n'))}
            className="cursor-pointer self-start border-0 bg-transparent p-0 text-[13px] text-muted-strong underline hover:text-brown"
          >
            {copied === 'codes' ? 'Copied' : 'Copy all codes'}
          </button>
          <label className="flex cursor-pointer items-start gap-3 text-[14px]">
            <input
              type="checkbox"
              checked={saved}
              onChange={(e) => setSaved(e.target.checked)}
              className="mt-0.5 size-[18px] cursor-pointer accent-brown"
            />
            I saved these codes somewhere safe.
          </label>
          <Button
            className="h-[46px] w-full"
            disabled={!saved}
            onClick={() => finished && done(finished)}
          >
            Continue to {join ? 'the dashboard' : 'your dashboard'}
            <Icon name="arrowRight" size={16} />
          </Button>
        </section>
      ) : null}

      {stage === 'credentials' && demoButton && !join ? (
        <div className="flex flex-col gap-2.5 border-t border-hairline pt-5">
          <Button
            variant="secondary"
            className="h-[46px] w-full"
            loading={demoBusy}
            onClick={() => void tryDemo()}
          >
            Try the demo
          </Button>
          <p className="m-0 text-center text-[13px] text-muted-strong">
            Look around with sample data. Read-only, no account needed.
          </p>
          {demoError ? (
            <p role="alert" className="m-0 text-center text-[13px] text-danger">
              {demoError}
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="flex flex-wrap justify-between gap-2.5 border-t border-hairline pt-5 text-sm">
        <span className="inline-flex items-center gap-2 text-[13px] text-muted-strong">
          <Icon name="shield" size={16} />
          {PRIVACY_CLAIM_SHORT}
        </span>
      </div>
    </div>
  )
}
