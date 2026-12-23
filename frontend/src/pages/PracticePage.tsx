import { useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { PageHeading, useAnnounce } from '../lib/a11y'
import { api, ApiError } from '../lib/api'
import { useApi } from '../lib/useApi'
import type { CheckResult, PracticeSet } from '../lib/types'
import { Breadcrumbs, ErrorMessage, Loading } from '../components/Status'
import { QuestionField } from '../components/QuestionField'
import { usePageCommands } from '../lib/voice/VoiceProvider'
import { useQuestionCursor } from '../lib/voice/useQuestionCursor'

export default function PracticePage() {
  const { topicId } = useParams()
  const { data, error, loading } = useApi<PracticeSet>(`/api/topics/${topicId}/practice`)
  const cursor = useQuestionCursor(data?.questions.length ?? 0, 'practice')
  const forms = useRef<(HTMLFormElement | null)[]>([])
  usePageCommands({
    next_question: cursor.next,
    previous_question: cursor.previous,
    repeat: () => cursor.itemText(),
    check_answer: () => { forms.current[cursor.current.current]?.requestSubmit() },
  })
  if (loading && !data) return <Loading what="practice questions" />
  if (error || !data) return <ErrorMessage error={error!} />
  return (
    <>
      <Breadcrumbs items={[{ label: 'Dashboard', to: '/' }, { label: data.topic_title, to: `/topics/${data.topic_id}` }, { label: 'Practice' }]} />
      <PageHeading title={`Practice: ${data.topic_title}`}>Practice: {data.topic_title}</PageHeading>
      <p className="mb-4">
        {data.questions.length} practice questions. Check each answer to hear whether it is right and why. Practice does not affect your assessment score.
      </p>
      <ol className="space-y-6">
        {data.questions.map((q, i) => (
          <li key={q.id} id={`practice-item-${i}`} tabIndex={-1} onFocus={cursor.onFocusItem(i)}>
            <PracticeItem q={q} number={i + 1} formRef={(el) => { forms.current[i] = el }} />
          </li>
        ))}
      </ol>
      <p className="mt-8 flex flex-wrap gap-6">
        <Link to={`/topics/${data.topic_id}/assessment`}>Go to the assessment for {data.topic_title}</Link>
        <Link to={`/topics/${data.topic_id}`}>Back to the lesson</Link>
      </p>
    </>
  )
}

function PracticeItem({ q, number, formRef }: { q: PracticeSet['questions'][number]; number: number; formRef: (el: HTMLFormElement | null) => void }) {
  const announce = useAnnounce()
  const [value, setValue] = useState('')
  const [result, setResult] = useState<CheckResult | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function check(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return // button stays focusable (aria-disabled) so focus is never lost
    if (!value.trim()) {
      setErr('Please give an answer before checking.')
      announce(`Question ${number}: please give an answer before checking.`, 'assertive')
      return
    }
    setBusy(true)
    setErr(null)
    try {
      const r = await api.post<CheckResult>(`/api/practice/questions/${q.id}/check`, { response: value })
      setResult(r)
      announce(`Question ${number}: ${r.is_correct ? 'Correct.' : `Not correct. The correct answer is ${r.correct_answer}.`} ${r.explanation}`)
    } catch (e) {
      const m = e instanceof ApiError ? e.message : 'Could not check the answer.'
      setErr(m)
      announce(m, 'assertive')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form ref={formRef} onSubmit={check} className="border-2 border-gray-300 rounded bg-white p-4" aria-label={`Practice question ${number}`} noValidate>
      <QuestionField q={q} value={value} onChange={(v) => { setValue(v); setResult(null) }} idPrefix="practice" number={number} />
      {q.last_result !== null && !result && (
        <p className="text-muted mb-2">Last time you answered this {q.last_result ? 'correctly' : 'incorrectly'}.</p>
      )}
      <button type="submit" aria-disabled={busy} className="bg-brand text-white font-semibold px-4 py-2 rounded hover:bg-brand-dark aria-disabled:opacity-60">
        {busy ? 'Checking…' : `Check answer to question ${number}`}
      </button>
      {err && <p className="mt-2 text-red-800 font-semibold">{err}</p>}
      {result && (
        <div className={`mt-3 border-l-4 p-3 ${result.is_correct ? 'border-green-700 bg-green-50' : 'border-red-700 bg-red-50'}`}>
          <p className="font-bold">{result.is_correct ? 'Correct.' : 'Not correct.'}</p>
          <p>Your answer: {result.your_answer}. Correct answer: {result.correct_answer}.</p>
          <p className="mt-1">Explanation: {result.explanation}</p>
        </div>
      )}
    </form>
  )
}
