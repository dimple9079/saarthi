import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { PageHeading, useAnnounce } from '../lib/a11y'
import { ApiError } from '../lib/api'
import { usePageCommands } from '../lib/voice/VoiceProvider'
import { say } from '../lib/voice/messages'
import VoiceAccessPanel from '../components/VoiceAccessPanel'
import { rememberedVoiceLanguages } from '../lib/voice/rememberedLanguage'
import { reply } from '../lib/voice/replies'

export default function LoginPage() {
  const { user, login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const announce = useAnnounce()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)
  const errorRef = useRef<HTMLDivElement>(null)
  const submitInFlight = useRef(false)
  const [errorCount, setErrorCount] = useState(0)
  // Move focus to the error so screen-reader and keyboard users learn about it immediately.
  useEffect(() => {
    if (errorCount) errorRef.current?.focus()
  }, [errorCount])
  const fillDemo = () => {
    setEmail('demo.student@saarthi.app')
    setPassword('saarthi-demo-2026')
    const msg = 'Local demo account details filled in. Press Sign in, or say sign in and answer yes.'
    announce(msg)
    document.getElementById('email')?.focus()
    return msg
  }
  usePageCommands({
    focus_email: () => focusField('email', 'Email'),
    focus_password: () => focusField('password', 'Password'),
    use_demo: () => (import.meta.env.DEV ? fillDemo() : 'Demo account is available only in local development.'),
    help: () => say('auth_help', rememberedVoiceLanguages().response),
    submit: () => {
      if (submitInFlight.current) return reply('signin_in_progress', rememberedVoiceLanguages().response)
      formRef.current?.requestSubmit()
      return reply('signin_submitting', rememberedVoiceLanguages().response)
    },
    confirmation_prompt: () => say('confirm_signin', rememberedVoiceLanguages().response),
  })

  const from = (location.state as { from?: string } | null)?.from ?? '/'
  if (user) return <Navigate to={from} replace />

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (submitInFlight.current) return
    if (!email.trim() || !password) {
      setError('Enter both your email and your password.')
      setErrorCount((c) => c + 1)
      return
    }
    submitInFlight.current = true
    setSubmitting(true)
    setError(null)
    try {
      const u = await login(email.trim(), password)
      announce(`Signed in. Welcome, ${u.display_name}.`)
      navigate(from, { replace: true })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Sign in failed. Please try again.')
      setErrorCount((c) => c + 1)
    } finally {
      submitInFlight.current = false
      setSubmitting(false)
    }
  }

  return (
    <div className="relative isolate grid gap-10 lg:grid-cols-[1.25fr_1fr] lg:items-center lg:min-h-[70vh]">
      <Decor />
      <div className="relative">
        <PageHeading title="Sign in" size="xl" eyebrow="Free pilot · CBSE Class XI–XII Science">
          Sign in to <span className="accent-serif">SAARTHI</span>
        </PageHeading>
        <p className="display text-[clamp(1.6rem,3.6vw,2.6rem)] mt-2 max-w-2xl" aria-hidden="true">
          Science, <span className="accent-serif">by ear</span> and by touch.
        </p>
        <p className="mt-5 text-lg text-muted max-w-xl">Accessible Science learning for CBSE Class XI and XII.</p>
        <ul className="mt-6 flex flex-wrap gap-2" aria-label="What SAARTHI offers">
          <li className="chip chip-plain">Screen reader first</li>
          <li className="chip chip-plain">Spoken equations</li>
          <li className="chip chip-plain">Braille files</li>
          <li className="chip chip-plain">Voice commands</li>
        </ul>
      </div>

      <div className="relative space-y-5">
        <div className="login-atlas p-6 sm:p-7">
          {error && (
            <div ref={errorRef} tabIndex={-1} role="alert" id="login-error" className="notice notice-bad mb-4 pop-in">
              <strong>Sign in problem: </strong>
              {error}
            </div>
          )}
          <form ref={formRef} onSubmit={onSubmit} noValidate aria-describedby={error ? 'login-error' : undefined}>
            <div className="mb-4">
              <label htmlFor="email" className="label">
                Email
              </label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="username"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                aria-invalid={!!error}
                className="field"
              />
            </div>
            <div className="mb-5">
              <label htmlFor="password" className="label">
                Password
              </label>
              <input
                id="password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-invalid={!!error}
                className="field"
              />
              <label className="mt-2 inline-flex items-center gap-2 text-sm cursor-pointer">
                <input type="checkbox" checked={showPassword} onChange={(e) => setShowPassword(e.target.checked)} className="w-4 h-4 accent-[var(--accent-text)]" />
                Show what I typed
              </label>
            </div>
            <button type="submit" disabled={submitting} data-busy={submitting} className="btn btn-primary w-full">
              {submitting ? 'Signing in…' : 'Sign in'}
            </button>
          </form>
        </div>
        <VoiceAccessPanel />
        {import.meta.env.DEV && (
          <section aria-labelledby="demo-heading" className="ticket !shadow-none !grid-cols-[1fr_auto] rotate-[-1deg]">
            <div className="ticket-body">
              <h2 id="demo-heading" className="eyebrow mb-2">Local development demo</h2>
              <p>Demo account credentials are available only in the local development build.</p>
            </div>
            <div className="ticket-tab">
              <button type="button" className="btn btn-dark btn-sm !px-3" onClick={fillDemo}>
                Use demo
              </button>
            </div>
          </section>
        )}
        <p className="text-sm text-muted">
          Judge / demo emails: <span className="font-mono">student@saarthi.local</span>, <span className="font-mono">teacher@saarthi.local</span>.
          The demo password is provided in the hackathon submission or your local <span className="font-mono">.env</span>.
        </p>
        <p className="text-sm text-muted">
          New to SAARTHI? <Link to="/register">Create an account</Link>.
        </p>
      </div>
    </div>
  )
}

function focusField(id: string, label: string) {
  document.getElementById(id)?.focus()
  return say('field_focused', 'en', label)
}

/** A quiet orbital diagram, decorative only. */
function Decor() {
  return (
    <div aria-hidden="true" className="atlas-login-art pointer-events-none -z-10 hidden md:block">
      <span />
    </div>
  )
}
