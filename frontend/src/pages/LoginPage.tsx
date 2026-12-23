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
    <div className="max-w-md">
      <PageHeading title="Sign in">Sign in to SAARTHI</PageHeading>
      <p className="mb-4">Accessible Science learning for CBSE Class XI and XII.</p>
      {error && (
        <div ref={errorRef} tabIndex={-1} role="alert" id="login-error" className="border-l-4 border-red-700 bg-red-50 p-3 mb-4">
          <strong>Sign in problem: </strong>
          {error}
        </div>
      )}
      <form onSubmit={onSubmit} noValidate aria-describedby={error ? 'login-error' : undefined}>
        <div className="mb-4">
          <label htmlFor="email" className="block font-semibold mb-1">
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
            className="w-full border-2 border-gray-700 rounded px-3 py-2 bg-white"
          />
        </div>
        <div className="mb-4">
          <label htmlFor="password" className="block font-semibold mb-1">
            Password
          </label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-invalid={!!error}
            className="w-full border-2 border-gray-700 rounded px-3 py-2 bg-white"
          />
        </div>
        <button type="submit" disabled={submitting} className="bg-brand text-white font-semibold px-5 py-2 rounded hover:bg-brand-dark disabled:opacity-60">
          {submitting ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
      <section aria-labelledby="demo-heading" className="mt-8 border-2 border-gray-300 rounded p-4 bg-white">
        <h2 id="demo-heading" className="font-bold text-lg">Demo account</h2>
        <p>
          Email: <span className="font-mono">demo.student@saarthi.app</span>
        </p>
        <p>
          Password: <span className="font-mono">saarthi-demo-2026</span>
        </p>
      </section>
    </div>
  )
}
