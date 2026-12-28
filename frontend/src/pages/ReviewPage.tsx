import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { PageHeading, useAnnounce } from '../lib/a11y'
import { api, ApiError } from '../lib/api'
import { useApi } from '../lib/useApi'
import { useAuth } from '../lib/auth'
import { ErrorMessage, Loading } from '../components/Status'

interface TopicSummary {
  topic_id: number
  title: string
  questions: number
  build_team_reviews: number
  independent_reviews: number
  independently_approved: boolean
}
interface Rec {
  id: number
  question_id: number | null
  reviewer_name: string
  reviewer_type: 'build_team' | 'independent_teacher'
  verdict: 'approved' | 'changes_requested' | 'rejected'
  checks: string[]
  notes: string
  created_at: string
}
interface RQ {
  id: number
  kind: string
  order: number
  prompt: string
  qtype: string
  options: { id: string; text: string }[] | null
  accepted_answers: string[] | null
  correct_option: string | null
  numeric_answer: number | null
  tolerance: number | null
  unit: string | null
  explanation: string
}

const CHECKS: [string, string][] = [
  ['ncert_alignment', 'NCERT alignment'],
  ['terminology', 'Terminology'],
  ['calculations', 'Calculations'],
  ['units', 'Units'],
  ['equations', 'Equations'],
  ['answer_key', 'Answer key'],
  ['difficulty', 'Difficulty'],
  ['spoken_maths', 'Spoken maths'],
  ['braille_maths', 'Braille maths'],
]
const VERDICT = { approved: 'Approved', changes_requested: 'Changes requested', rejected: 'Rejected' }
const TYPE = { build_team: 'Build team check', independent_teacher: 'Independent teacher' }

function NotReviewer() {
  return (
    <>
      <PageHeading title="Content review" eyebrow="Reviewer workspace">Content review</PageHeading>
      <p>Content review is only for reviewer accounts. <Link to="/">Return to dashboard</Link>.</p>
    </>
  )
}

export function ReviewListPage() {
  const { user } = useAuth()
  const { data, error, loading } = useApi<TopicSummary[]>(user?.role === 'reviewer' ? '/api/review/topics' : null)
  if (user?.role !== 'reviewer') return <NotReviewer />
  return (
    <>
      <PageHeading title="Content review" eyebrow="Reviewer workspace">Content review</PageHeading>
      <p className="mb-4">
        Record academic reviews of the approved topics and their questions. Build team checks and independent teacher
        reviews are kept separate. A topic counts as independently approved only when the latest independent teacher
        review of its lesson is an approval.
      </p>
      {loading && <Loading what="topics" />}
      {error && <ErrorMessage error={error} />}
      {data && (
        <div className="table-wrap atlas-review-table" tabIndex={0} role="region" aria-label="Topics awaiting review"><table className="w-full border-collapse">
          <caption className="text-left font-semibold p-3">{data.length} topics, {data.reduce((a, t) => a + t.questions, 0)} questions</caption>
          <thead>
            <tr>
              <th scope="col" className="text-left p-3 bg-[var(--bg-2)]">Topic</th>
              <th scope="col" className="text-left p-3 bg-[var(--bg-2)]">Questions</th>
              <th scope="col" className="text-left p-3 bg-[var(--bg-2)]">Build team reviews</th>
              <th scope="col" className="text-left p-3 bg-[var(--bg-2)]">Independent reviews</th>
              <th scope="col" className="text-left p-3 bg-[var(--bg-2)]">Independently approved</th>
            </tr>
          </thead>
          <tbody>
            {data.map((t) => (
              <tr key={t.topic_id}>
                <th scope="row" className="text-left p-3 border-t border-[var(--line-soft)]"><Link to={`/review/${t.topic_id}`}>{t.title}</Link></th>
                <td className="p-3 border-t border-[var(--line-soft)]">{t.questions}</td>
                <td className="p-3 border-t border-[var(--line-soft)]">{t.build_team_reviews}</td>
                <td className="p-3 border-t border-[var(--line-soft)]">{t.independent_reviews}</td>
                <td className="p-3 border-t border-[var(--line-soft)]">{t.independently_approved ? 'Yes' : 'No'}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
      )}
    </>
  )
}

export function ReviewTopicPage() {
  const { topicId } = useParams()
  const { user } = useAuth()
  const announce = useAnnounce()
  const isReviewer = user?.role === 'reviewer'
  const topics = useApi<TopicSummary[]>(isReviewer ? '/api/review/topics' : null)
  const questions = useApi<RQ[]>(isReviewer ? `/api/review/topics/${topicId}/questions` : null)
  const [records, setRecords] = useState<Rec[]>([])
  const [target, setTarget] = useState('lesson')
  const [rtype, setRtype] = useState<'build_team' | 'independent_teacher'>('build_team')
  const [verdict, setVerdict] = useState<keyof typeof VERDICT>('approved')
  const [checks, setChecks] = useState<string[]>([])
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)
  const [formError, setFormError] = useState('')
  const errRef = useRef<HTMLParagraphElement>(null)

  useEffect(() => {
    if (isReviewer) api.get<Rec[]>(`/api/review/topics/${topicId}/records`).then(setRecords).catch(() => setRecords([]))
  }, [topicId, isReviewer])

  if (!isReviewer) return <NotReviewer />
  const title = topics.data?.find((t) => String(t.topic_id) === topicId)?.title ?? 'Topic'
  const qLabel = (id: number | null) => {
    if (id === null) return 'Lesson'
    const q = questions.data?.find((x) => x.id === id)
    return q ? `${q.kind === 'practice' ? 'Practice' : 'Assessment'} question ${q.order}` : `Question ${id}`
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    if (verdict !== 'approved' && !notes.trim()) {
      // Focus moves to the error, so screen readers read it once (no extra live announcement).
      setFormError('Please write notes explaining what needs to change.')
      setTimeout(() => errRef.current?.focus(), 0)
      return
    }
    setFormError('')
    setBusy(true)
    try {
      const rec = await api.post<Rec>('/api/review/records', {
        topic_id: Number(topicId),
        question_id: target === 'lesson' ? null : Number(target),
        reviewer_type: rtype,
        verdict,
        checks,
        notes,
      })
      setRecords((r) => [...r, rec])
      setNotes('')
      setChecks([])
      announce(`Review saved: ${qLabel(rec.question_id)}, ${VERDICT[rec.verdict]}, ${TYPE[rec.reviewer_type]}.`)
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Could not save the review.'
      setFormError(msg)
      announce(msg, 'assertive')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <PageHeading title={`Review: ${title}`} eyebrow="Reviewer workspace">Review: {title}</PageHeading>
      <p className="mb-6"><Link className="btn btn-outline btn-sm" to="/review"><span aria-hidden="true">←</span> Back to all topics</Link></p>

      <section aria-labelledby="qs-h" className="mb-8">
        <h2 id="qs-h" className="h2">Questions and answer keys</h2>
        {questions.loading && <Loading what="questions" />}
        {questions.error && <ErrorMessage error={questions.error} />}
        <ol className="space-y-4">
          {questions.data?.map((q) => (
            <li key={q.id} className="card-soft atlas-review-question p-4">
              <h3 className="font-semibold">{qLabel(q.id)}</h3>
              <p>{q.prompt}</p>
              {q.options && (
                <ul className="prose-list">
                  {q.options.map((o) => (
                    <li key={o.id}>{o.text}{o.id === q.correct_option ? ' (answer key)' : ''}</li>
                  ))}
                </ul>
              )}
              {q.qtype === 'numeric' && (
                <p>Answer key: {q.numeric_answer} {q.unit ?? ''}, accepted within plus or minus {q.tolerance ?? 0}.</p>
              )}
              {q.qtype === 'short_answer' && (
                <p>Accepted short answers: {q.accepted_answers?.join('; ') || 'No accepted answer configured.'}</p>
              )}
              <p className="text-muted">Explanation: {q.explanation}</p>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="form-h" className="mb-8">
        <h2 id="form-h" className="h2">Record a review</h2>
        <form onSubmit={submit} className="card atlas-review-form p-5 sm:p-7 space-y-5 max-w-3xl" noValidate>
          <div>
            <label htmlFor="rv-target" className="label">What are you reviewing?</label>
            <select id="rv-target" value={target} onChange={(e) => setTarget(e.target.value)} className="field">
              <option value="lesson">Lesson</option>
              {questions.data?.map((q) => <option key={q.id} value={q.id}>{qLabel(q.id)}</option>)}
            </select>
          </div>
          <fieldset>
            <legend className="font-bold mb-2">Reviewer type</legend>
            {(Object.keys(TYPE) as (keyof typeof TYPE)[]).map((k) => (
              <label key={k} className="option mb-2"><input type="radio" name="rtype" value={k} checked={rtype === k} onChange={() => setRtype(k)} /> {TYPE[k]}</label>
            ))}
          </fieldset>
          <fieldset>
            <legend className="font-bold mb-2">Verdict</legend>
            {(Object.keys(VERDICT) as (keyof typeof VERDICT)[]).map((k) => (
              <label key={k} className="option mb-2"><input type="radio" name="verdict" value={k} checked={verdict === k} onChange={() => setVerdict(k)} /> {VERDICT[k]}</label>
            ))}
          </fieldset>
          <fieldset>
            <legend className="font-bold mb-2">Checks you completed</legend>
            {CHECKS.map(([k, label]) => (
              <label key={k} className="option mb-2">
                <input type="checkbox" checked={checks.includes(k)} onChange={(e) => setChecks((c) => (e.target.checked ? [...c, k] : c.filter((x) => x !== k)))} /> {label}
              </label>
            ))}
          </fieldset>
          <div>
            <label htmlFor="rv-notes" className="label">Notes</label>
            <p id="rv-notes-hint" className="hint mb-2">Required when you request changes or reject.</p>
            <textarea id="rv-notes" aria-describedby={`rv-notes-hint${formError ? ' rv-error' : ''}`} aria-invalid={formError ? true : undefined}
              value={notes} onChange={(e) => setNotes(e.target.value)} rows={4} maxLength={4000} className="field" />
          </div>
          {formError && <p id="rv-error" ref={errRef} tabIndex={-1} className="notice notice-bad pop-in font-semibold">{formError}</p>}
          <button type="submit" aria-disabled={busy} data-busy={busy} className="btn btn-primary">
            {busy ? 'Saving…' : 'Save review'}
          </button>
        </form>
      </section>

      <section aria-labelledby="rec-h">
        <h2 id="rec-h" className="h2">Review history</h2>
        {records.length === 0 ? <p>No reviews recorded yet.</p> : (
          <ul className="space-y-2">
            {records.map((r) => (
              <li key={r.id} className="card-soft p-4">
                {qLabel(r.question_id)}: {VERDICT[r.verdict]} by {r.reviewer_name} ({TYPE[r.reviewer_type]}), {new Date(r.created_at).toLocaleDateString('en-IN')}.
                {r.checks.length > 0 && <> Checks: {r.checks.map((c) => CHECKS.find(([k]) => k === c)?.[1] ?? c).join(', ')}.</>}
                {r.notes && <> Notes: {r.notes}</>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  )
}
