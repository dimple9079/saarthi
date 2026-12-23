import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { PageHeading, useAnnounce } from '../lib/a11y'
import { ApiError } from '../lib/api'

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
  const errorRef = useRef<HTMLDivElement>(null)
  const [errorCount, setErrorCount] = useState(0)
  // Move focus to the error so screen-reader and keyboard users learn about it immediately.
  useEffect(() => {
    if (errorCount) errorRef.current?.focus()
  }, [errorCount])

  const from = (location.state as { from?: string } | null)?.from ?? '/'
  if (user) return <Navigate to={from} replace />

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!email.trim() || !password) {
      setError('Enter both your email and your password.')
      setErrorCount((c) => c + 1)
      return
    }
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
        <div className="card p-6 sm:p-7 shadow-[6px_6px_0_var(--shadow)]">
          {error && (
            <div ref={errorRef} tabIndex={-1} role="alert" id="login-error" className="notice notice-bad mb-4 pop-in">
              <strong>Sign in problem: </strong>
              {error}
            </div>
          )}
          <form onSubmit={onSubmit} noValidate aria-describedby={error ? 'login-error' : undefined}>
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
        <section aria-labelledby="demo-heading" className="ticket !shadow-none !grid-cols-[1fr_auto] rotate-[-1deg]">
          <div className="ticket-body">
            <h2 id="demo-heading" className="eyebrow mb-2">Demo account</h2>
            <p>
              Email: <span className="font-mono">demo.student@saarthi.app</span>
            </p>
            <p>
              Password: <span className="font-mono">saarthi-demo-2026</span>
            </p>
          </div>
          <div className="ticket-tab">
            <button type="button" className="btn btn-dark btn-sm !px-3" onClick={() => { setEmail('demo.student@saarthi.app'); setPassword('saarthi-demo-2026'); announce('Demo account details filled in. Press Sign in.'); document.getElementById('email')?.focus() }}>
              Use demo
            </button>
          </div>
        </section>
      </div>
    </div>
  )
}

/** Floating decorative shapes from the reference hero. Hidden from assistive technology; static with reduced motion. */
function Decor() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 hidden md:block">
      <span className="float absolute top-[2%] left-[46%] w-7 h-7 rounded-full bg-[var(--accent)]" />
      <span className="float absolute -top-[6%] right-[-1%] w-14 h-14 rounded-full border-[10px] border-[#C9E265]" style={{ animationDelay: '-2s', ['--r' as string]: '20deg' }} />
      <span className="float absolute -bottom-[10%] right-[30%] w-6 h-14 rounded-full bg-[#5B5BD6]" style={{ animationDelay: '-4s', ['--r' as string]: '-30deg' }} />
      <span className="float absolute -bottom-[8%] left-[2%] w-4 h-4 rounded-full border-2 border-[var(--accent)]" style={{ animationDelay: '-1s' }} />
    </div>
  )
}
