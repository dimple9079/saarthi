import { useEffect, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { PageHeading, useAnnounce } from '../lib/a11y'
import { api, ApiError } from '../lib/api'
import { useApi } from '../lib/useApi'
import { useAuth } from '../lib/auth'
import { ErrorMessage, Loading } from '../components/Status'
import { FreeBodyDiagramPanel } from '../components/FreeBodyDiagramPanel'
import { DraftImportPanel } from '../components/DraftImportPanel'

interface TopicSummary {
  topic_id: number
  title: string
  subject_slug: string
  authorized_for_user: boolean
  content_language: 'en' | 'hi' | 'mr'
  content_version: number
  lesson_status: 'draft' | 'review' | 'approved'
  questions: number
  build_team_reviews: number
  independent_reviews: number
  independently_approved: boolean
}
interface Rec {
  id: number
  question_id: number | null
  content_id: number | null
  content_language: string | null
  content_version: number | null
  question_version: number | null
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
  language: string
  version: number
  status: string
  prompt: string
  qtype: string
  options: { id: string; text: string }[] | null
  accepted_answers: string[] | null
  correct_option: string | null
  numeric_answer: number | null
  tolerance: number | null
  unit: string | null
  explanation: string
  difficulty: 'easy' | 'medium' | 'hard' | null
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
const REQUIRED_LESSON_CHECKS = ['ncert_alignment', 'terminology', 'equations', 'spoken_maths', 'braille_maths']
const REQUIRED_QUESTION_CHECKS = ['ncert_alignment', 'terminology', 'calculations', 'units', 'equations', 'answer_key', 'difficulty']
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
  const [statusFilter, setStatusFilter] = useState<'all' | 'draft' | 'review' | 'approved'>('all')
  if (user?.role !== 'reviewer') return <NotReviewer />
  const visible = (data ?? []).filter((t) => statusFilter === 'all' || t.lesson_status === statusFilter)
  return (
    <>
      <PageHeading title="Content review" eyebrow="Reviewer workspace">Content review</PageHeading>
      <p className="mb-4">
        Review the latest authored lesson version and question versions. Build-team checks cannot publish new versions;
        only an operator-verified independent subject-teacher account can approve a version for students.
      </p>
      {loading && <Loading what="topics" />}
      {error && <ErrorMessage error={error} />}
      {data && (
        <>
          <div className="mb-4 flex flex-wrap items-end gap-3 text-sm">
            <label>
              <span className="block text-xs font-medium mb-1">Lesson status</span>
              <select className="field !min-h-[2.2rem]" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}>
                <option value="all">All ({data.length})</option>
                <option value="draft">Draft ({data.filter((t) => t.lesson_status === 'draft').length})</option>
                <option value="review">Review ({data.filter((t) => t.lesson_status === 'review').length})</option>
                <option value="approved">Approved ({data.filter((t) => t.lesson_status === 'approved').length})</option>
              </select>
            </label>
          </div>
          <div className="table-wrap atlas-review-table" tabIndex={0} role="region" aria-label="Lesson versions available for review"><table className="w-full border-collapse">
          <caption className="text-left font-semibold p-3">{visible.length} lesson versions, {visible.reduce((a, t) => a + t.questions, 0)} latest questions</caption>
          <thead>
            <tr>
              <th scope="col" className="text-left p-3 bg-[var(--bg-2)]">Topic</th>
              <th scope="col" className="text-left p-3 bg-[var(--bg-2)]">Subject</th>
              <th scope="col" className="text-left p-3 bg-[var(--bg-2)]">Language</th>
              <th scope="col" className="text-left p-3 bg-[var(--bg-2)]">Lesson version</th>
              <th scope="col" className="text-left p-3 bg-[var(--bg-2)]">Lesson status</th>
              <th scope="col" className="text-left p-3 bg-[var(--bg-2)]">Questions</th>
              <th scope="col" className="text-left p-3 bg-[var(--bg-2)]">Build team reviews</th>
              <th scope="col" className="text-left p-3 bg-[var(--bg-2)]">Independent reviews</th>
              <th scope="col" className="text-left p-3 bg-[var(--bg-2)]">Independently approved</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((t) => (
              <tr key={`${t.topic_id}:${t.content_language}`}>
                <th scope="row" className="text-left p-3 border-t border-[var(--line-soft)]"><Link to={`/review/${t.topic_id}?language=${t.content_language}`}>{t.title}</Link></th>
                <td className="p-3 border-t border-[var(--line-soft)] capitalize">{t.subject_slug}{t.authorized_for_user ? ' (authorized)' : ''}</td>
                <td className="p-3 border-t border-[var(--line-soft)]">{t.content_language.toUpperCase()}</td>
                <td className="p-3 border-t border-[var(--line-soft)]">v{t.content_version}</td>
                <td className="p-3 border-t border-[var(--line-soft)]">{t.lesson_status}</td>
                <td className="p-3 border-t border-[var(--line-soft)]">{t.questions}</td>
                <td className="p-3 border-t border-[var(--line-soft)]">{t.build_team_reviews}</td>
                <td className="p-3 border-t border-[var(--line-soft)]">{t.independent_reviews}</td>
                <td className="p-3 border-t border-[var(--line-soft)]">{t.independently_approved ? 'Yes' : 'No'}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
        </>
      )}
    </>
  )
}

export function ReviewTopicPage() {
  const { topicId } = useParams()
  const [searchParams, setSearchParams] = useSearchParams()
  const requestedLanguage = searchParams.get('language')
  const language: 'en' | 'hi' | 'mr' = requestedLanguage === 'hi' || requestedLanguage === 'mr' ? requestedLanguage : 'en'
  const { user } = useAuth()
  const announce = useAnnounce()
  const isReviewer = user?.role === 'reviewer'
  const [reloadKey, setReloadKey] = useState(0)
  const [records, setRecords] = useState<Rec[]>([])
  const topics = useApi<TopicSummary[]>(isReviewer ? `/api/review/topics?refresh=${reloadKey}` : null)
  const questions = useApi<RQ[]>(isReviewer ? `/api/review/topics/${topicId}/questions?language=${language}&refresh=${reloadKey}` : null)
  const [target, setTarget] = useState('lesson')
  const [verdict, setVerdict] = useState<keyof typeof VERDICT | ''>('')
  const [checks, setChecks] = useState<string[]>([])
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)
  const [diffBusyId, setDiffBusyId] = useState<number | null>(null)
  const [diffDrafts, setDiffDrafts] = useState<Record<number, string>>({})
  const [qStatusFilter, setQStatusFilter] = useState<'all' | 'draft' | 'review' | 'approved'>('all')
  const [qKindFilter, setQKindFilter] = useState<'all' | 'practice' | 'assessment'>('all')
  const [qDiffFilter, setQDiffFilter] = useState<'all' | 'unclassified' | 'easy' | 'medium' | 'hard'>('all')
  const [formError, setFormError] = useState('')
  const errRef = useRef<HTMLParagraphElement>(null)

  async function saveDifficulty(q: RQ) {
    const chosen = diffDrafts[q.id] ?? q.difficulty ?? ''
    if (!chosen || diffBusyId === q.id) return
    setDiffBusyId(q.id)
    setFormError('')
    try {
      const res = await api.patch<{ difficulty: string; reviewer_name: string }>(`/api/review/questions/${q.id}/difficulty`, {
        difficulty: chosen,
        expected_version: q.version,
      })
      setReloadKey((k) => k + 1)
      api.get<Rec[]>(`/api/review/topics/${topicId}/records`).then(setRecords).catch(() => {})
      announce(`Difficulty saved for ${qLabel(q.id)}: ${res.difficulty}.`)
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Could not save difficulty.'
      setFormError(msg)
      announce(msg, 'assertive')
    } finally {
      setDiffBusyId(null)
    }
  }

  useEffect(() => {
    if (isReviewer) api.get<Rec[]>(`/api/review/topics/${topicId}/records`).then(setRecords).catch(() => setRecords([]))
  }, [topicId, isReviewer])
  useEffect(() => { setTarget('lesson') }, [language])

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
    if (!verdict) {
      setFormError('Please select a review verdict before saving.')
      setTimeout(() => errRef.current?.focus(), 0)
      return
    }
    const isLesson = target === 'lesson'
    const currentTopic = topics.data?.find((t) => String(t.topic_id) === topicId && t.content_language === language)
    const currentQuestion = isLesson ? null : questions.data?.find((q) => String(q.id) === target)
    const expectedVersion = isLesson ? currentTopic?.content_version : currentQuestion?.version
    if (verdict === 'approved') {
      const required = isLesson ? REQUIRED_LESSON_CHECKS : REQUIRED_QUESTION_CHECKS
      const missing = required.filter((c) => !checks.includes(c))
      if (missing.length > 0 && currentTopic?.authorized_for_user) {
        setFormError(`Complete required checks before approving: ${missing.map((k) => CHECKS.find(([c]) => c === k)?.[1] ?? k).join(', ')}.`)
        setTimeout(() => errRef.current?.focus(), 0)
        return
      }
    }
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
        question_id: isLesson ? null : Number(target),
        content_language: language,
        expected_version: expectedVersion ?? undefined,
        verdict,
        checks,
        notes,
      })
      setRecords((r) => [...r, rec])
      setReloadKey((key) => key + 1)
      setNotes('')
      setChecks([])
      setVerdict('')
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
        <div className="flex flex-wrap items-end gap-3 mb-4">
          <h2 id="qs-h" className="h2 !mb-0 mr-auto">Questions and answer keys</h2>
          <label className="text-xs">
            <span className="block mb-1 font-medium">Question status</span>
            <select className="field !min-h-[2.2rem]" value={qStatusFilter} onChange={(e) => setQStatusFilter(e.target.value as typeof qStatusFilter)}>
              <option value="all">All</option>
              <option value="draft">Draft</option>
              <option value="review">Review</option>
              <option value="approved">Approved</option>
            </select>
          </label>
          <label className="text-xs">
            <span className="block mb-1 font-medium">Question type</span>
            <select className="field !min-h-[2.2rem]" value={qKindFilter} onChange={(e) => setQKindFilter(e.target.value as typeof qKindFilter)}>
              <option value="all">All</option>
              <option value="practice">Practice</option>
              <option value="assessment">Assessment</option>
            </select>
          </label>
          <label className="text-xs">
            <span className="block mb-1 font-medium">Difficulty filter</span>
            <select className="field !min-h-[2.2rem]" value={qDiffFilter} onChange={(e) => setQDiffFilter(e.target.value as typeof qDiffFilter)}>
              <option value="all">All</option>
              <option value="unclassified">Unclassified</option>
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>
          </label>
        </div>
        {questions.loading && <Loading what="questions" />}
        {questions.error && <ErrorMessage error={questions.error} />}
        <ol className="space-y-4">
          {(questions.data ?? []).filter((q) => {
            if (qStatusFilter !== 'all' && q.status !== qStatusFilter) return false
            if (qKindFilter !== 'all' && q.kind !== qKindFilter) return false
            if (qDiffFilter === 'unclassified' && q.difficulty !== null) return false
            if (qDiffFilter !== 'all' && qDiffFilter !== 'unclassified' && q.difficulty !== qDiffFilter) return false
            return true
          }).map((q) => (
            <li key={q.id} className="card-soft atlas-review-question p-4">
              <h3 className="font-semibold">{qLabel(q.id)} · v{q.version} · {q.status}</h3>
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
              <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                <label htmlFor={`diff-${q.id}`} className="font-medium">Difficulty:</label>
                <select
                  id={`diff-${q.id}`}
                  value={diffDrafts[q.id] ?? q.difficulty ?? ''}
                  onChange={(e) => setDiffDrafts((d) => ({ ...d, [q.id]: e.target.value }))}
                  className="field !min-h-[2.2rem] !w-auto"
                >
                  <option value="">Unclassified</option>
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </select>
                <button
                  type="button"
                  disabled={diffBusyId === q.id || !(diffDrafts[q.id] ?? '')}
                  className="btn btn-outline btn-sm"
                  onClick={() => void saveDifficulty(q)}
                >
                  {diffBusyId === q.id ? 'Saving…' : 'Save difficulty'}
                </button>
                <span className="text-xs text-muted">
                  Current: <strong className="capitalize">{q.difficulty ?? 'unclassified'}</strong>
                </span>
              </div>
              <p className="mt-1 text-xs text-muted" id={`diff-rubric-${q.id}`}>
                Rubric — Easy: single-step recall or direct formula substitution. Medium: two-step reasoning, unit conversion, or graph reading. Hard: multi-step synthesis or exam-level application.
              </p>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="form-h" className="mb-8">
        <h2 id="form-h" className="h2">Record a review</h2>
        <form onSubmit={submit} className="card atlas-review-form p-5 sm:p-7 space-y-5 max-w-3xl" noValidate>
          <div>
            <label htmlFor="rv-language" className="label">Content language</label>
            <select id="rv-language" value={language} onChange={(e) => setSearchParams({ language: e.target.value })} className="field">
              <option value="en">English</option>
              <option value="hi">Hindi</option>
              <option value="mr">Marathi</option>
            </select>
          </div>
          <div>
            <label htmlFor="rv-target" className="label">What are you reviewing?</label>
            <select id="rv-target" value={target} onChange={(e) => setTarget(e.target.value)} className="field">
              <option value="lesson">Lesson</option>
              {questions.data?.map((q) => <option key={q.id} value={q.id}>{qLabel(q.id)}</option>)}
            </select>
          </div>
          <p className="hint">Reviewer provenance is assigned by the server from the signed-in account. Independent-teacher status cannot be selected here.</p>
          <fieldset>
            <legend className="font-bold mb-2">Verdict (required)</legend>
            {(Object.keys(VERDICT) as (keyof typeof VERDICT)[]).map((k) => (
              <label key={k} className="option mb-2"><input type="radio" name="verdict" value={k} checked={verdict === k} onChange={() => setVerdict(k)} /> {VERDICT[k]}</label>
            ))}
          </fieldset>
          <fieldset>
            <legend className="font-bold mb-2">Checks you completed</legend>
            <p className="hint mb-2">
              Required for independent approval:{' '}
              {(target === 'lesson' ? REQUIRED_LESSON_CHECKS : REQUIRED_QUESTION_CHECKS)
                .map((k) => CHECKS.find(([c]) => c === k)?.[1] ?? k)
                .join(', ')}.
            </p>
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
                {qLabel(r.question_id)}: {VERDICT[r.verdict]} by {r.reviewer_name} ({TYPE[r.reviewer_type]}), {r.question_id === null ? `${r.content_language ?? 'unknown'} lesson v${r.content_version ?? '?'}` : `question v${r.question_version ?? '?'}`}, {new Date(r.created_at).toLocaleDateString('en-IN')}.
                {r.checks.length > 0 && <> Checks: {r.checks.map((c) => CHECKS.find(([k]) => k === c)?.[1] ?? c).join(', ')}.</>}
                {r.notes && <> Notes: {r.notes}</>}
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="mt-8 space-y-6">
        <DraftImportPanel />
        <FreeBodyDiagramPanel />
      </div>
    </>
  )
}
