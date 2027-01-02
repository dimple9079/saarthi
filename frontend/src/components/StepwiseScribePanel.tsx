import { useEffect, useRef, useState, type FormEvent } from 'react'
import { api, ApiError } from '../lib/api'
import { useAnnounce } from '../lib/a11y'
import { speak } from '../lib/voice/VoiceProvider'
import type { VoiceLang } from '../lib/voice/messages'

type ScribeLanguage = 'en' | 'hi' | 'hinglish' | 'mr'

interface StepAudit {
  step_number: number
  raw_text: string
  spoken_text: string
  status: 'valid' | 'error' | 'needs_review'
  error_type: 'none' | 'sign_flip' | 'arithmetic_slip' | 'algebra_slip' | 'unparseable' | 'out_of_scope'
}

interface ScribeResult {
  overall_status: 'all_valid' | 'error_found' | 'needs_review'
  first_error_step: number | null
  steps_audit: StepAudit[]
  socratic_nudge: string
  verified_deterministically: boolean
}

const ERROR_LABELS: Record<StepAudit['error_type'], string> = {
  none: 'Valid',
  sign_flip: 'Sign flip detected',
  arithmetic_slip: 'Arithmetic/substitution slip detected',
  algebra_slip: 'Algebra slip detected',
  unparseable: 'Could not parse step',
  out_of_scope: 'Outside deterministic scope — review with teacher',
}

export default function StepwiseScribePanel() {
  const announce = useAnnounce()
  const resultHeadingRef = useRef<HTMLHeadingElement>(null)
  const [problem, setProblem] = useState('')
  const [steps, setSteps] = useState<string[]>(['2x + 6 = 14', '2x = 8', 'x = 4'])
  const [language, setLanguage] = useState<ScribeLanguage>('en')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<ScribeResult | null>(null)

  useEffect(() => {
    if (result) resultHeadingRef.current?.focus()
  }, [result])

  const updateStep = (idx: number, val: string) => {
    setSteps((prev) => prev.map((s, i) => (i === idx ? val : s)))
  }

  const addStep = () => {
    if (steps.length >= 12) {
      announce('Maximum of 12 steps reached.', 'assertive')
      return
    }
    setSteps((prev) => [...prev, ''])
    announce(`Added step ${steps.length + 1}.`)
  }

  const removeStep = (idx: number) => {
    if (steps.length <= 1) return
    setSteps((prev) => prev.filter((_, i) => i !== idx))
    announce(`Removed step ${idx + 1}.`)
  }

  const readBackSteps = () => {
    const clean = steps.map((s, i) => (s.trim() ? `Step ${i + 1}: ${s.trim()}` : '')).filter(Boolean)
    if (!clean.length) {
      announce('Enter at least one step to read back.', 'assertive')
      return
    }
    const text = clean.join('. ').replace(/=/g, ' equals ').replace(/\^2/g, ' squared').replace(/\^3/g, ' cubed')
    if (!speak(text, language as VoiceLang)) announce(text)
  }

  const onCheck = async (e: FormEvent) => {
    e.preventDefault()
    const trimmed = steps.map((s) => s.trim()).filter(Boolean)
    if (!trimmed.length) {
      const msg = 'Please enter at least one derivation step.'
      setError(msg)
      announce(msg, 'assertive')
      return
    }
    setBusy(true)
    setError(null)
    setResult(null)
    announce('Checking your derivation steps.')
    try {
      const res = await api.post<ScribeResult>('/api/stem/check-steps', {
        problem_statement: problem.trim(),
        steps: trimmed,
        language,
      })
      setResult(res)
      const statusMsg = res.overall_status === 'all_valid'
        ? 'All steps verified deterministically.'
        : res.overall_status === 'error_found'
          ? `Issue found starting at step ${res.first_error_step}. Zero-spoiler Socratic nudge ready.`
          : 'Needs teacher review — some steps are outside deterministic scope.'
      announce(statusMsg)
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Could not check steps right now.'
      setError(msg)
      announce(msg, 'assertive')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section
      id="scribe-checker"
      aria-labelledby="scribe-heading"
      className="atlas-panel p-5 sm:p-7 mt-8 max-w-4xl space-y-5"
    >
      <div>
        <h2 id="scribe-heading" tabIndex={-1} className="h2 !mb-1">
          Voice Stepwise Math Scribe Checker
        </h2>
        <p className="text-sm text-muted">
          Type or dictate each step of your algebra or physics derivation. SAARTHI checks equivalence deterministically
          and gives a zero-spoiler Socratic nudge without revealing the final answer.
        </p>
      </div>

      <form onSubmit={onCheck} className="space-y-4" noValidate>
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_12rem]">
          <div>
            <label htmlFor="scribe-problem" className="label">Problem statement (optional)</label>
            <input
              id="scribe-problem"
              className="field"
              placeholder="e.g. Solve 2x + 6 = 14"
              value={problem}
              onChange={(e) => setProblem(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="scribe-lang" className="label">Nudge language</label>
            <select
              id="scribe-lang"
              className="field"
              value={language}
              onChange={(e) => setLanguage(e.target.value as ScribeLanguage)}
            >
              <option value="en">English</option>
              <option value="hi">Hindi</option>
              <option value="hinglish">Hinglish</option>
              <option value="mr">Marathi</option>
            </select>
          </div>
        </div>

        <fieldset className="space-y-3">
          <legend className="label">Your derivation steps (max 12)</legend>
          {steps.map((val, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <label htmlFor={`scribe-step-${idx}`} className="sr-only">Step {idx + 1}</label>
              <span aria-hidden="true" className="text-sm font-semibold w-14 shrink-0">Step {idx + 1}</span>
              <input
                id={`scribe-step-${idx}`}
                className="field font-mono"
                value={val}
                onChange={(e) => updateStep(idx, e.target.value)}
                placeholder={idx === 0 ? 'e.g. 2x + 6 = 14 or u = 0, a = 4, t = 5' : 'Next step'}
              />
              {steps.length > 1 && (
                <button
                  type="button"
                  className="btn btn-outline btn-sm shrink-0"
                  onClick={() => removeStep(idx)}
                  aria-label={`Remove step ${idx + 1}`}
                >
                  Remove
                </button>
              )}
            </div>
          ))}
          <button type="button" className="btn btn-outline btn-sm" onClick={addStep} disabled={steps.length >= 12}>
            Add Step
          </button>
        </fieldset>

        {error && <p role="alert" className="notice notice-err">{error}</p>}

        <div className="flex flex-wrap gap-3 pt-1">
          <button type="button" className="btn btn-outline" onClick={readBackSteps}>
            Read Back My Steps
          </button>
          <button type="submit" disabled={busy} aria-disabled={busy} className="btn btn-primary">
            {busy ? 'Checking steps…' : 'Check My Steps (Zero-Spoiler)'}
          </button>
        </div>
      </form>

      {result && (
        <div className="card-soft p-4 sm:p-5 space-y-4" aria-labelledby="scribe-result-h">
          <div className="flex flex-wrap items-center gap-3">
            <h3 id="scribe-result-h" ref={resultHeadingRef} tabIndex={-1} className="font-semibold text-lg mr-auto">
              Step check result
            </h3>
            <span className={result.verified_deterministically ? 'badge badge-ok' : 'badge badge-warn'}>
              {result.verified_deterministically ? 'Verified Deterministically' : 'Needs Teacher Review'}
            </span>
          </div>

          <ol className="space-y-2 text-sm">
            {result.steps_audit.map((st) => (
              <li key={st.step_number} className="flex flex-wrap items-baseline gap-2">
                <strong>Step {st.step_number}:</strong>
                <span className="font-mono">{st.raw_text}</span>
                <span className={st.status === 'valid' ? 'text-muted' : st.status === 'error' ? 'font-semibold' : 'text-muted'}>
                  — {ERROR_LABELS[st.error_type]}
                </span>
              </li>
            ))}
          </ol>

          <div role="status" aria-live="polite" className="notice notice-info space-y-2">
            <p>
              <strong>Zero-spoiler Socratic nudge:</strong> {result.socratic_nudge}
            </p>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => { if (!speak(result.socratic_nudge, language as VoiceLang)) announce(result.socratic_nudge) }}
            >
              Read Nudge Aloud
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
