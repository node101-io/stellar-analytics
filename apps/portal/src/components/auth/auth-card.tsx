import { useId, useState } from 'react'
import { Button } from '../ui/button'
import { Field, Input } from '../ui/field'
import { Icon } from '../icons'
import { cn } from '#/lib/cn'

export type AuthMode = 'login' | 'signup'

export interface AuthResult {
  mode: AuthMode
  email: string
  org?: string
}

interface AuthCardProps {
  mode: AuthMode
  onModeChange: (mode: AuthMode) => void
  onComplete: (result: AuthResult) => void
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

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

/**
 * Two-step form from the design: credentials, then an authenticator code.
 * Phase 1 is a demo: nothing is checked against a server, and any 6 digits pass.
 */
export function AuthCard({ mode, onModeChange, onComplete }: AuthCardProps) {
  const [step, setStep] = useState<1 | 2>(1)
  const [org, setOrg] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const headingId = useId()
  const signup = mode === 'signup'

  function switchMode(next: AuthMode) {
    setStep(1)
    setErrors({})
    onModeChange(next)
  }

  function submitCredentials(e: React.FormEvent) {
    e.preventDefault()
    const next: Record<string, string> = {}
    if (signup && !org.trim())
      next.org = 'Enter your project or organization name.'
    if (!EMAIL_RE.test(email.trim()))
      next.email = 'Enter a valid email address.'
    if (signup ? password.length < 12 : password.length === 0) {
      next.password = signup
        ? 'Use at least 12 characters.'
        : 'Enter your password.'
    }
    setErrors(next)
    if (Object.keys(next).length === 0) setStep(2)
  }

  function submitCode(e: React.FormEvent) {
    e.preventDefault()
    if (!/^\d{6}$/.test(code)) {
      setErrors({ code: 'Enter the 6-digit code from your authenticator app.' })
      return
    }
    setErrors({})
    onComplete({
      mode,
      email: email.trim(),
      ...(signup ? { org: org.trim() } : {}),
    })
  }

  return (
    <div className="flex w-full max-w-[460px] flex-col gap-6 rounded-xl border border-brown/[0.06] bg-white p-9 shadow-[0_20px_50px_rgba(43,20,8,0.06)]">
      <div
        role="group"
        aria-label="Account"
        className="flex gap-0.5 rounded-md border border-line bg-white p-[3px]"
      >
        {(['login', 'signup'] as const).map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={mode === m}
            onClick={() => switchMode(m)}
            className={cn(
              'inline-flex h-[34px] flex-1 cursor-pointer items-center justify-center rounded-[9px] border-0 text-sm font-medium',
              mode === m
                ? 'bg-brown text-white'
                : 'bg-transparent hover:bg-[#f5f1ee]',
            )}
          >
            {m === 'login' ? 'Log in' : 'Create account'}
          </button>
        ))}
      </div>

      {step === 1 ? (
        <form
          noValidate
          onSubmit={submitCredentials}
          aria-labelledby={headingId}
          className="flex flex-col gap-[22px]"
        >
          <div className="flex flex-col gap-1.5">
            <h2
              id={headingId}
              className="text-[28px] leading-[1.15] font-medium tracking-[-0.7px]"
            >
              {signup ? 'Create your account.' : 'Welcome back.'}
            </h2>
            <p className="text-[15px] text-muted-strong">
              {signup
                ? 'Free for every Stellar project. Takes about a minute.'
                : 'Log in to see how your sites are doing.'}
            </p>
          </div>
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
            <Field label="Password" error={errors.password}>
              {({ id, describedBy }) => (
                <Input
                  id={id}
                  type="password"
                  aria-describedby={describedBy}
                  aria-invalid={Boolean(errors.password)}
                  autoComplete={signup ? 'new-password' : 'current-password'}
                  placeholder="At least 12 characters"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              )}
            </Field>
            <Button type="submit" className="mt-1 h-[46px] w-full">
              Continue
              <Icon name="arrowRight" size={16} />
            </Button>
          </div>
          <div className="flex items-center gap-2.5 text-[13px] text-muted-strong">
            <StepDots step={1} />
            Step 1 of 2. Next, your authenticator code.
          </div>
        </form>
      ) : (
        <form
          noValidate
          onSubmit={submitCode}
          aria-labelledby={headingId}
          className="flex flex-col gap-[22px]"
        >
          <div className="flex flex-col gap-1.5">
            <h2
              id={headingId}
              className="text-[28px] leading-[1.15] font-medium tracking-[-0.7px]"
            >
              {signup ? 'Set up two-factor.' : 'Enter your code.'}
            </h2>
            <p className="text-[15px] text-muted-strong">
              {signup
                ? 'Scan the QR code with an authenticator app, then enter the 6-digit code.'
                : 'Open your authenticator app and enter the current 6-digit code.'}
            </p>
          </div>
          {signup ? (
            <div className="flex items-center gap-[18px] rounded-lg border border-hairline bg-panel p-4">
              <div className="flex size-28 flex-none items-center justify-center rounded-md border-[1.5px] border-dashed border-input-border text-center text-xs text-muted-strong">
                QR code
                <br />
                placeholder
              </div>
              <div className="min-w-0">
                <div className="eyebrow">Or enter this key</div>
                <div className="mt-1.5 font-mono text-sm tracking-[0.04em] break-all">
                  JBSW Y3DP EHPK 3PXP
                </div>
              </div>
            </div>
          ) : null}
          <Field
            label="6-digit code"
            error={errors.code}
            help="Demo: any 6 digits work. Real two-factor arrives after the MVP."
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
            <Button
              variant="secondary"
              className="h-[46px]"
              onClick={() => {
                setStep(1)
                setErrors({})
              }}
            >
              Back
            </Button>
            <Button type="submit" className="h-[46px] flex-1">
              {signup ? 'Create account' : 'Log in'}
              <Icon name="arrowRight" size={16} />
            </Button>
          </div>
          <div className="flex items-center gap-2.5 text-[13px] text-muted-strong">
            <StepDots step={2} />
            Step 2 of 2.
          </div>
        </form>
      )}

      <div className="flex flex-wrap justify-between gap-2.5 border-t border-hairline pt-5 text-sm">
        <span className="inline-flex items-center gap-2 text-[13px] text-muted-strong">
          <Icon name="shield" size={16} />
          No cookies. No IP stored.
        </span>
      </div>
    </div>
  )
}
