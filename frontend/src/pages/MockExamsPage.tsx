import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { PageHeading, useAnnounce } from '../lib/a11y'
import { api, ApiError } from '../lib/api'
import { useAuth } from '../lib/auth'
import type { VoiceLang } from '../lib/voice/messages'
import { speak, usePageCommands, useVoice, useVoiceContext } from '../lib/voice/VoiceProvider'

interface Readiness {
  status: 'insufficient_evidence' | 'building' | 'ready'
  readiness_percent: number | null
  confidence: 'low' | 'medium' | 'high'
  assessment_attempts: number
  mock_exams_submitted: number
  practice_attempts: number
  weak_topic_count?: number
  revision_due_count?: number
  next_best_action?: string | null
  limitations: string[]
  disclaimer: string
}

interface ExamQuestion {
  id: number
  order: number
  qtype: 'mcq' | 'numeric' | 'short_answer'
  prompt: string
  options: { id: string; text: string }[] | null
  unit: string | null
}

interface ExamReview {
  question_id: number
  order: number
  prompt: string
  is_correct: boolean
  your_answer: string
  correct_answer: string
  explanation: string
}

interface MockExamData {
  id: number
  title: string
  subject_slug: string | null
  class_level: number | null
  duration_minutes: number
  total_marks: number
  status: 'in_progress' | 'submitted' | 'expired'
  answers: Record<string, string>
  score: number | null
  passed: boolean | null
  results: ExamReview[] | null
  remaining_seconds: number
  questions?: ExamQuestion[]
}

function formatClock(sec: number): string {
  const m = Math.floor(Math.max(0, sec) / 60)
  const s = Math.max(0, sec) % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

export function formatExamQuestionSpeech(q: ExamQuestion): string {
  const opts = q.qtype === 'mcq' && q.options?.length
    ? ' Options: ' + q.options.map((o) => `Option ${o.id.toUpperCase()}: ${o.text}`).join('. ') + '.'
    : q.unit ? ` Answer in ${q.unit}.` : ''
  return `Question ${q.order}: ${q.prompt}${opts}`
}

export default function MockExamsPage() {
  const { user } = useAuth()
  const { tell, sessionActive } = useVoice()
  const announce = useAnnounce()
  const voiceLang = (user?.voice_response_language ?? 'en') as VoiceLang
  const [searchParams, setSearchParams] = useSearchParams()
  const [readiness, setReadiness] = useState<Readiness | null>(null)
  const [exams, setExams] = useState<MockExamData[]>([])
  const [active, setActive] = useState<MockExamData | null>(null)
  const [currentIdx, setCurrentIdx] = useState(0)
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [subject, setSubject] = useState('')
  const [questionCount, setQuestionCount] = useState(5)
  const [durationMinutes, setDurationMinutes] = useState(15)
  const [busy, setBusy] = useState(false)
  const [autosaveStatus, setAutosaveStatus] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const submissionKeysRef = useRef<Record<number, string>>({})
  const lastAutoReadKeyRef = useRef<string | null>(null)

  const readQuestionAloud = (q: ExamQuestion) => {
    const text = formatExamQuestionSpeech(q)
    if (!speak(text, voiceLang)) announce(text)
    else announce(`Reading question ${q.order}.`)
  }

  const moveQuestion = (nextIdx: number) => {
    const qs = active?.questions
    if (!qs || !qs.length) return undefined
    const clamped = Math.max(0, Math.min(qs.length - 1, nextIdx))
    setCurrentIdx(clamped)
    const q = qs[clamped]
    window.setTimeout(() => document.getElementById(`mock-q-fieldset-${q.id}`)?.focus(), 0)
    const text = formatExamQuestionSpeech(q)
    if (!tell(text, sessionActive())) announce(text)
    return text
  }

  const getSubmissionKey = (examId: number) => {
    if (!submissionKeysRef.current[examId]) {
      submissionKeysRef.current[examId] = `exam-${examId}-${Date.now()}`
    }
    return submissionKeysRef.current[examId]
  }

  useVoiceContext({
    page: 'exams',
    subject: active?.subject_slug ?? undefined,
    assessment_state: active?.status === 'in_progress'
      ? 'in_progress'
      : active?.status === 'submitted'
        ? 'submitted'
        : 'none',
  })

  const refresh = async () => {
    try {
      const [r, list] = await Promise.all([
        api.get<Readiness>('/api/exams/readiness'),
        api.get<MockExamData[]>('/api/exams'),
      ])
      setReadiness(r)
      setExams(list)
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : 'Could not load mock exams.')
    }
  }

  useEffect(() => { void refresh() }, [])

  useEffect(() => {
    const paramId = Number(searchParams.get('examId') || '0')
    if (paramId > 0 && (!active || active.id !== paramId)) {
      void openExam(paramId)
    }
    const paramSubject = searchParams.get('subject')
    if (paramSubject && ['physics', 'chemistry', 'mathematics', 'biology'].includes(paramSubject)) {
      setSubject(paramSubject)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams])

  useEffect(() => {
    if (!active || active.status !== 'in_progress') return
    const timer = window.setInterval(() => {
      setActive((prev) => prev && prev.status === 'in_progress'
        ? { ...prev, remaining_seconds: Math.max(0, prev.remaining_seconds - 1) }
        : prev)
    }, 1000)
    return () => window.clearInterval(timer)
  }, [active?.id, active?.status])

  async function createExam(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setErr(null)
    setAutosaveStatus(null)
    try {
      const created = await api.post<MockExamData>('/api/exams', {
        subject_slug: subject || null,
        question_count: questionCount,
        duration_minutes: durationMinutes,
      })
      setActive(created)
      setCurrentIdx(0)
      setAnswers(created.answers ?? {})
      setSearchParams({ examId: String(created.id) }, { replace: true })
      const startMsg = `Started ${created.title}. ${created.duration_minutes} minutes remaining.`
      const firstQ = created.questions?.[0]
      if (firstQ && sessionActive()) {
        lastAutoReadKeyRef.current = `${created.id}:${firstQ.id}`
        tell(`${startMsg} ${formatExamQuestionSpeech(firstQ)}`, false)
      }
      announce(startMsg)
      await refresh()
    } catch (error) {
      const msg = error instanceof ApiError ? error.message : 'Could not create mock exam.'
      setErr(msg)
      announce(msg, 'assertive')
    } finally {
      setBusy(false)
    }
  }

  async function openExam(id: number) {
    setErr(null)
    setAutosaveStatus(null)
    try {
      const data = await api.get<MockExamData>(`/api/exams/${id}`)
      setActive(data)
      setCurrentIdx(0)
      setAnswers(data.answers ?? {})
      setSearchParams({ examId: String(data.id) }, { replace: true })
      const timeNote = data.status === 'in_progress' ? ` Time remaining: ${formatClock(data.remaining_seconds)}.` : ''
      const openMsg = `Opened ${data.title}. Status: ${data.status}.${timeNote}`
      const firstQ = data.status === 'in_progress' ? data.questions?.[0] : undefined
      if (firstQ && sessionActive()) {
        lastAutoReadKeyRef.current = `${data.id}:${firstQ.id}`
        tell(`${openMsg} ${formatExamQuestionSpeech(firstQ)}`, false)
      }
      announce(openMsg)
    } catch (error) {
      setErr(error instanceof ApiError ? error.message : 'Could not open mock exam.')
    }
  }

  async function saveAnswers() {
    if (!active || active.status !== 'in_progress') return
    try {
      const updated = await api.put<MockExamData>(`/api/exams/${active.id}/answers`, { answers })
      setActive((prev) => prev ? { ...prev, remaining_seconds: updated.remaining_seconds, status: updated.status } : prev)
      const msg = `Mock exam answers saved. Time remaining: ${formatClock(updated.remaining_seconds)}.`
      setAutosaveStatus(msg)
      announce(msg)
    } catch (error) {
      const msg = error instanceof ApiError ? error.message : 'Could not autosave answers.'
      setAutosaveStatus(msg)
      announce(msg, 'assertive')
    }
  }

  async function submitExam() {
    if (!active || busy) return
    setBusy(true)
    setErr(null)
    try {
      const submitted = await api.post<MockExamData>(`/api/exams/${active.id}/submit`, {
        answers,
        submission_key: getSubmissionKey(active.id),
      })
      setActive(submitted)
      setAutosaveStatus(null)
      announce(`Mock exam submitted. Score: ${submitted.score} out of ${submitted.total_marks}.`)
      await refresh()
    } catch (error) {
      const msg = error instanceof ApiError ? error.message : 'Could not submit mock exam.'
      setErr(msg)
      announce(msg, 'assertive')
    } finally {
      setBusy(false)
    }
  }

  usePageCommands({
    confirmation_prompt: () => active?.status === 'in_progress'
      ? `Are you sure you want to submit ${active.title}? You have ${formatClock(active.remaining_seconds)} remaining.`
      : undefined,
    submit: () => {
      if (!active || active.status !== 'in_progress') return 'There is no active mock exam to submit.'
      void submitExam()
      return 'Submitting your mock exam.'
    },
    next_question: () => {
      const qs = active?.questions
      if (!active || active.status !== 'in_progress' || !qs?.length) return 'There is no active mock exam question.'
      if (currentIdx >= qs.length - 1) return `You are already on the last question, question ${qs[qs.length - 1].order}.`
      return moveQuestion(currentIdx + 1)
    },
    previous_question: () => {
      const qs = active?.questions
      if (!active || active.status !== 'in_progress' || !qs?.length) return 'There is no active mock exam question.'
      if (currentIdx <= 0) return 'You are already on the first question.'
      return moveQuestion(currentIdx - 1)
    },
    read_options: () => {
      const q = active?.status === 'in_progress' ? active.questions?.[currentIdx] : undefined
      if (!q) return 'No active mock exam question is open.'
      if (q.qtype !== 'mcq' || !q.options?.length) return `Question ${q.order} is not a multiple-choice question.`
      return q.options.map((o) => `Option ${o.id.toUpperCase()}: ${o.text}`).join('. ') + '.'
    },
    repeat: () => {
      if (!active) return 'No mock exam is open. Create or select a mock exam below.'
      if (active.status === 'in_progress') {
        const q = active.questions?.[currentIdx]
        if (q) return formatExamQuestionSpeech(q)
        return `${active.title}. Status: in progress. Time remaining: ${formatClock(active.remaining_seconds)}.`
      }
      if (active.status === 'submitted') {
        return `${active.title}. Submitted. Score: ${active.score} out of ${active.total_marks}.`
      }
      return `${active.title}. Timer expired.`
    },
  })

  useEffect(() => {
    if (!active || active.status !== 'in_progress' || !active.questions?.length) return
    const q = active.questions[currentIdx]
    if (!q || !sessionActive()) return
    const key = `${active.id}:${q.id}`
    if (lastAutoReadKeyRef.current === key) return
    lastAutoReadKeyRef.current = key
    tell(formatExamQuestionSpeech(q), false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active?.id, active?.status, currentIdx])

  return (
    <>
      <PageHeading title="Mock Exams & Readiness" eyebrow="Exam intelligence · approved CBSE questions">
        Mock Exams &amp; Readiness
      </PageHeading>
      {err && <div role="alert" className="notice notice-bad mb-4">{err}</div>}

      {readiness && (
        <section aria-labelledby="readiness-heading" className="atlas-panel p-5 sm:p-6 mb-8 max-w-3xl">
          <h2 id="readiness-heading" className="h2">Exam readiness</h2>
          <p className="font-semibold">
            {readiness.status === 'insufficient_evidence'
              ? 'Insufficient evidence for an estimate yet.'
              : `Estimate: ${readiness.readiness_percent}% (${readiness.status}, ${readiness.confidence} confidence)`}
          </p>
          <p className="hint mt-1">
            Based on {readiness.assessment_attempts} topic assessment(s), {readiness.mock_exams_submitted} mock exam(s),
            and {readiness.practice_attempts} practice attempt(s).
          </p>
          {(readiness.weak_topic_count !== undefined || readiness.revision_due_count !== undefined) && (
            <p className="text-sm mt-2">
              Topics needing review: <strong>{readiness.weak_topic_count ?? 0}</strong> · Revisions due now: <strong>{readiness.revision_due_count ?? 0}</strong>
            </p>
          )}
          {readiness.next_best_action && (
            <p className="text-sm mt-2">
              <strong>Next best step:</strong> {readiness.next_best_action}
            </p>
          )}
          {readiness.limitations.length > 0 && (
            <ul className="list-disc pl-6 mt-2 text-sm">
              {readiness.limitations.map((item, i) => <li key={i}>{item}</li>)}
            </ul>
          )}
          <p className="hint mt-2">{readiness.disclaimer}</p>
        </section>
      )}

      {active && (
        <section aria-labelledby="active-exam-heading" className="card p-5 sm:p-6 mb-8 max-w-3xl">
          <h2 id="active-exam-heading" className="h2">{active.title}</h2>
          <p role="status" aria-live="polite" className="notice notice-info mb-4">
            Status: {active.status}.{' '}
            {active.status === 'in_progress'
              ? `Time remaining: ${formatClock(active.remaining_seconds)}.`
              : active.status === 'submitted'
                ? `Score: ${active.score} out of ${active.total_marks}.`
                : 'Timer expired.'}
          </p>
          {autosaveStatus && (
            <p role="status" aria-live="polite" className="hint mb-3">{autosaveStatus}</p>
          )}

          {active.status === 'in_progress' && active.questions && (
            <form onSubmit={(e) => { e.preventDefault(); void submitExam() }} className="space-y-5">
              {active.questions.map((q, idx) => (
                <fieldset
                  key={q.id}
                  id={`mock-q-fieldset-${q.id}`}
                  tabIndex={-1}
                  className="card-soft p-4"
                  onFocus={() => setCurrentIdx(idx)}
                >
                  <legend className="font-semibold mb-2">Question {q.order}: {q.prompt}</legend>
                  <div className="mb-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      aria-label={`Read question ${q.order} aloud`}
                      onClick={() => { setCurrentIdx(idx); readQuestionAloud(q) }}
                    >
                      Read Question Aloud
                    </button>
                  </div>
                  {q.qtype === 'mcq' && q.options ? (
                    <div className="space-y-2">
                      {q.options.map((o) => (
                        <label key={o.id} className="option">
                          <input
                            type="radio"
                            name={`mock-q-${q.id}`}
                            value={o.id}
                            checked={(answers[String(q.id)] ?? '') === o.id}
                            onChange={(e) => setAnswers((prev) => ({ ...prev, [String(q.id)]: e.target.value }))}
                          />
                          <span>{o.id.toUpperCase()}: {o.text}</span>
                        </label>
                      ))}
                    </div>
                  ) : (
                    <input
                      type="text"
                      className="field"
                      aria-label={`Answer for question ${q.order}`}
                      value={answers[String(q.id)] ?? ''}
                      onChange={(e) => setAnswers((prev) => ({ ...prev, [String(q.id)]: e.target.value }))}
                    />
                  )}
                </fieldset>
              ))}
              <div className="flex flex-wrap gap-3">
                <button type="button" className="btn btn-outline" onClick={() => void saveAnswers()}>
                  Save progress
                </button>
                <button type="submit" disabled={busy} className="btn btn-primary">
                  {busy ? 'Submitting…' : 'Submit mock exam'}
                </button>
              </div>
            </form>
          )}

          {active.status === 'submitted' && active.results && (
            <ol className="space-y-3 mt-4">
              {active.results.map((r) => (
                <li key={r.question_id} className="card-soft p-4">
                  <p className="font-semibold">
                    Question {r.order}: {r.is_correct ? 'Correct' : 'Incorrect'} — {r.prompt}
                  </p>
                  <p className="text-sm mt-1">Your answer: {r.your_answer}. Correct answer: {r.correct_answer}.</p>
                  <p className="hint mt-1">{r.explanation}</p>
                </li>
              ))}
            </ol>
          )}
        </section>
      )}

      <section aria-labelledby="new-exam-heading" className="atlas-panel p-5 sm:p-6 mb-8 max-w-3xl">
        <h2 id="new-exam-heading" className="h2">Start a mock exam</h2>
        <form onSubmit={createExam} className="grid gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="exam-subject" className="label">Subject</label>
            <select id="exam-subject" className="field" value={subject} onChange={(e) => setSubject(e.target.value)}>
              <option value="">All approved subjects</option>
              <option value="physics">Physics</option>
              <option value="chemistry">Chemistry</option>
              <option value="mathematics">Mathematics</option>
              <option value="biology">Biology</option>
            </select>
          </div>
          <div>
            <label htmlFor="exam-count" className="label">Questions</label>
            <input id="exam-count" type="number" min={1} max={30} className="field" value={questionCount}
              onChange={(e) => setQuestionCount(Number(e.target.value))} />
          </div>
          <div>
            <label htmlFor="exam-duration" className="label">Duration (min)</label>
            <input id="exam-duration" type="number" min={1} max={180} className="field" value={durationMinutes}
              onChange={(e) => setDurationMinutes(Number(e.target.value))} />
          </div>
          <div className="sm:col-span-3">
            <button type="submit" disabled={busy} className="btn btn-primary">
              {busy ? 'Creating…' : 'Create & start mock exam'}
            </button>
          </div>
        </form>
      </section>

      {exams.length > 0 && (
        <section aria-labelledby="past-exams-heading" className="max-w-3xl">
          <h2 id="past-exams-heading" className="h2">Your mock exams</h2>
          <ul className="space-y-2">
            {exams.map((ex) => (
              <li key={ex.id}>
                <button type="button" className="btn btn-outline btn-sm w-full !justify-between" onClick={() => void openExam(ex.id)}>
                  <span>{ex.title} ({ex.status})</span>
                  <span>{ex.status === 'submitted' ? `${ex.score}/${ex.total_marks}` : `${ex.duration_minutes} min`}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}
