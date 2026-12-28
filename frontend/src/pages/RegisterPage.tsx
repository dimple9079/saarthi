import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { PageHeading, useAnnounce } from '../lib/a11y'
import { ApiError } from '../lib/api'
import { useAuth } from '../lib/auth'
import { usePageCommands } from '../lib/voice/VoiceProvider'
import { say } from '../lib/voice/messages'
import VoiceAccessPanel from '../components/VoiceAccessPanel'
import { rememberedVoiceLanguages } from '../lib/voice/rememberedLanguage'
import { reply } from '../lib/voice/replies'

export default function RegisterPage() {
  const { user, register } = useAuth()
  const announce = useAnnounce()
  const navigate = useNavigate()
  const location = useLocation()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [classLevel, setClassLevel] = useState<'' | '11' | '12'>('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [errorCount, setErrorCount] = useState(0)
  const formRef = useRef<HTMLFormElement>(null)
  const errorRef = useRef<HTMLDivElement>(null)
  const submitInFlight = useRef(false)

  useEffect(() => {
    if (errorCount) errorRef.current?.focus()
  }, [errorCount])

  usePageCommands({
    focus_name: () => focusField('display-name', 'Name'),
    focus_email: () => focusField('register-email', 'Email'),
    focus_password: () => focusField('register-password', 'Password'),
    focus_class: () => focusField('class-level', 'Class'),
    help: () => say('auth_help', rememberedVoiceLanguages().response),
    submit: () => {
      if (submitInFlight.current) return reply('register_in_progress', rememberedVoiceLanguages().response)
      formRef.current?.requestSubmit()
      return reply('register_submitting', rememberedVoiceLanguages().response)
    },
    confirmation_prompt: () => say('confirm_register', rememberedVoiceLanguages().response),
  })

  if (user) return <Navigate to="/" replace />

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (submitInFlight.current) return
    if (!name.trim() || !email.trim() || !password || !classLevel) {
      showError('Enter your name, email, password, and class.')
      return
    }
    if (password.length < 8) {
      showError('Your password must be at least 8 characters long.')
      return
    }

    submitInFlight.current = true
    setSubmitting(true)
    setError(null)
    try {
      const selectedClass: 11 | 12 = classLevel === '11' ? 11 : 12
      const created = await register(name.trim(), email.trim(), password, selectedClass)
      announce(`Account created. Welcome, ${created.display_name}.`)
      const from = (location.state as { from?: string } | null)?.from ?? '/'
      navigate(from, { replace: true })
    } catch (err) {
      showError(err instanceof ApiError ? err.message : 'Account creation failed. Please try again.')
    } finally {
      submitInFlight.current = false
      setSubmitting(false)
    }
  }

  function showError(message: string) {
    setError(message)
    setErrorCount((count) => count + 1)
  }

  return (
    <div className="max-w-3xl">
      <PageHeading title="Create account" eyebrow="Accessible student registration">Create your SAARTHI account</PageHeading>
      <p className="mb-6 text-lg text-muted">
        Registration creates a student account. Passwords are never accepted or entered through voice commands.
      </p>
      <div className="login-atlas p-5 sm:p-7">
        {error && (
          <div ref={errorRef} tabIndex={-1} role="alert" id="register-error" className="notice notice-bad mb-4 pop-in">
            <strong>Account not created: </strong>{error}
          </div>
        )}
        <form ref={formRef} onSubmit={onSubmit} noValidate aria-describedby={error ? 'register-error' : undefined}>
          <div className="mb-4">
            <label htmlFor="display-name" className="label">Name</label>
            <input id="display-name" name="name" autoComplete="name" required maxLength={120} value={name}
              onChange={(e) => setName(e.target.value)} aria-invalid={!!error} className="field" />
          </div>
          <div className="mb-4">
            <label htmlFor="register-email" className="label">Email</label>
            <input id="register-email" name="email" type="email" autoComplete="email" required value={email}
              onChange={(e) => setEmail(e.target.value)} aria-invalid={!!error} className="field" />
          </div>
          <div className="mb-4">
            <label htmlFor="register-password" className="label">Password</label>
            <p id="register-password-hint" className="hint mb-2">At least 8 characters. Do not speak your password into the microphone.</p>
            <input id="register-password" name="new-password" type={showPassword ? 'text' : 'password'}
              autoComplete="new-password" minLength={8} maxLength={200} required value={password}
              onChange={(e) => setPassword(e.target.value)} aria-describedby="register-password-hint"
              aria-invalid={!!error} className="field" />
            <label className="mt-2 inline-flex items-center gap-2 text-sm cursor-pointer">
              <input type="checkbox" checked={showPassword} onChange={(e) => setShowPassword(e.target.checked)}
                className="w-4 h-4 accent-[var(--accent-text)]" />
              Show what I typed
            </label>
          </div>
          <div className="mb-5">
            <label htmlFor="class-level" className="label">Class</label>
            <select id="class-level" name="class-level" required value={classLevel}
              onChange={(e) => setClassLevel(e.target.value as '' | '11' | '12')} aria-invalid={!!error} className="field">
              <option value="">Choose your class</option>
              <option value="11">Class XI</option>
              <option value="12">Class XII</option>
            </select>
          </div>
          <button type="submit" disabled={submitting} data-busy={submitting} className="btn btn-primary w-full">
            {submitting ? 'Creating account…' : 'Create account'}
          </button>
        </form>
      </div>
      <div className="mt-5"><VoiceAccessPanel registration /></div>
      <p className="mt-5">Already have an account? <Link to="/login">Sign in</Link>.</p>
    </div>
  )
}

function focusField(id: string, label: string) {
  document.getElementById(id)?.focus()
  return say('field_focused', 'en', label)
}
