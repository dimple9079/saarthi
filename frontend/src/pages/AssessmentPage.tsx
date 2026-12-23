import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { PageHeading, useAnnounce } from '../lib/a11y'
import { api, ApiError } from '../lib/api'
import { useApi } from '../lib/useApi'
import type { AssessmentSet, AttemptResult } from '../lib/types'
import { Breadcrumbs, ErrorMessage, Loading } from '../components/Status'
import { QuestionField } from '../components/QuestionField'
import { usePageCommands } from '../lib/voice/VoiceProvider'
import { useQuestionCursor } from '../lib/voice/useQuestionCursor'

const when = (iso: string) => new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })

export default function AssessmentPage() {
  const { topicId } = useParams()
  const announce = useAnnounce()
  const [reload, setReload] = useState(0)
  const { data, error, loading } = useApi<AssessmentSet>(`/api/topics/${topicId}/assessment?r=${reload}`)
  const [answers, setAnswers] = useState<Record<number, string>>({})
  const [result, setResult] = useState<AttemptResult | null>(null)
  const [confirmUnanswered, setConfirmUnanswered] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const resultRef = useRef<HTMLHeadingElement>(null)
  const warnRef = useRef<HTMLDivElement>(null)
  // The unanswered warning is focused (tabIndex -1) as a named group rather than role="alert": with both, Orca read it three times;
  // as a plain div, Orca read nothing on focus. Verified in Orca 2026-12-23.

  const cursor = useQuestionCursor(data?.questions.length ?? 0, 'assess')
  const formRef = useRef<HTMLFormElement>(null)
  usePageCommands({
    next_question: () => (result ? 'The assessment is already submitted.' : cursor.next()),
    previous_question: () => (result ? 'The assessment is already submitted.' : cursor.previous()),
    repeat: () => (result ? resultRef.current?.innerText ?? '' : cursor.itemText()),
    submit: () => { if (result) return 'The assessment is already submitted.'; formRef.current?.requestSubmit() },
  })

  useEffect(() => { if (result) resultRef.current?.focus() }, [result])
  useEffect(() => { if (confirmUnanswered) warnRef.current?.focus() }, [confirmUnanswered])

  if (loading && !data) return <Loading what="assessment" />
  if (error || !data) return <ErrorMessage error={error!} />

  const unanswered = data.questions.filter((q) => !answers[q.id]?.trim()).map((q) => data.questions.indexOf(q) + 1)

  async function submit(e?: React.FormEvent) {
    e?.preventDefault()
    if (busy) return
    if (unanswered.length && !confirmUnanswered) {
      setConfirmUnanswered(true)
      return
    }
    setBusy(true)
    setErr(null)
    try {
      const r = await api.post<AttemptResult>(`/api/topics/${data!.topic_id}/assessment`, { answers })
      setResult(r)
      setConfirmUnanswered(false)
      announce(`Assessment submitted. You scored ${r.score} out of ${r.total}.`)
    } catch (e) {
      const m = e instanceof ApiError ? e.message : 'Could not submit the assessment.'
      setErr(m)
      announce(m, 'assertive')
    } finally {
      setBusy(false)
    }
  }

  function retake() {
    setResult(null)
    setAnswers({})
    setReload((n) => n + 1)
  }

  return (
    <>
      <Breadcrumbs items={[{ label: 'Dashboard', to: '/' }, { label: data.topic_title, to: `/topics/${data.topic_id}` }, { label: 'Assessment' }]} />
      <PageHeading title={`Assessment: ${data.topic_title}`}>Assessment: {data.topic_title}</PageHeading>

      {result ? (
        <section aria-labelledby="result-heading">
          <h2 id="result-heading" ref={resultRef} tabIndex={-1} className="text-2xl font-bold mb-2">
            Your result: {result.score} out of {result.total} ({result.percent} percent). {result.passed ? 'Passed.' : 'Not passed yet.'}
          </h2>
          <p className="mb-4">
            The pass mark is {result.pass_mark_percent} percent.{' '}
            {result.passed ? 'This topic is now marked as completed and your result is saved.' : 'Your result is saved. Review the explanations below, then try again.'}
          </p>
          <h3 className="text-xl font-semibold mb-2">Review of each question</h3>
          <ol className="space-y-4">
            {result.review.map((r, i) => (
              <li key={r.question_id} className={`border-l-4 p-3 bg-white ${r.is_correct ? 'border-green-700' : 'border-red-700'}`}>
                <p className="font-semibold">Question {i + 1}: {r.is_correct ? 'Correct.' : 'Not correct.'}</p>
                <p>{r.prompt}</p>
                <p>Your answer: {r.your_answer}.</p>
                <p>Correct answer: <span data-testid="correct-answer">{r.correct_answer}</span>.</p>
                <p className="mt-1">Explanation: {r.explanation}</p>
              </li>
            ))}
          </ol>
          <p className="mt-6 flex flex-wrap gap-6">
            <button type="button" onClick={retake} className="bg-brand text-white font-semibold px-4 py-2 rounded hover:bg-brand-dark">Take the assessment again</button>
            <Link to={`/topics/${data.topic_id}`}>Back to the lesson</Link>
            <Link to="/">Go to dashboard</Link>
          </p>
        </section>
      ) : (
        <>
          <p className="mb-4">
            {data.questions.length} questions. Pass mark {data.pass_mark_percent} percent. Answers are marked only when you submit. You can move between questions with Tab.
          </p>
          <form ref={formRef} onSubmit={submit} noValidate aria-label={`Assessment for ${data.topic_title}`}>
            <ol className="space-y-6">
              {data.questions.map((q, i) => (
                <li key={q.id} id={`assess-item-${i}`} tabIndex={-1} onFocus={cursor.onFocusItem(i)} className="border-2 border-gray-300 rounded bg-white p-4">
                  <QuestionField q={q} number={i + 1} idPrefix="assess" value={answers[q.id] ?? ''}
                    onChange={(v) => { setAnswers((a) => ({ ...a, [q.id]: v })); setConfirmUnanswered(false) }} />
                </li>
              ))}
            </ol>
            {confirmUnanswered && unanswered.length > 0 && (
              <div ref={warnRef} data-testid="unanswered-warning" tabIndex={-1} role="group" aria-labelledby="unanswered-text unanswered-next" className="mt-4 border-l-4 border-amber-700 bg-amber-50 p-3">
                <p id="unanswered-text" className="font-semibold">
                  You have not answered question{unanswered.length > 1 ? 's' : ''} {unanswered.join(', ')}. Unanswered questions are marked wrong.
                </p>
                <p id="unanswered-next">Press "Submit anyway" to submit now, or go back and answer them.</p>
              </div>
            )}
            {err && <p className="mt-2 text-red-800 font-semibold">{err}</p>}
            <button type="submit" aria-disabled={busy} className="mt-4 bg-brand text-white font-semibold px-5 py-2 rounded hover:bg-brand-dark aria-disabled:opacity-60">
              {busy ? 'Submitting…' : confirmUnanswered && unanswered.length ? 'Submit anyway' : 'Submit assessment'}
            </button>
          </form>
        </>
      )}

      <section aria-labelledby="attempts-heading" className="mt-10">
        <h2 id="attempts-heading" className="text-xl font-bold mb-2">Previous attempts</h2>
        {data.attempts.length === 0 ? (
          <p>No previous attempts.</p>
        ) : (
          <ul className="list-disc pl-6">
            {data.attempts.map((a) => (
              <li key={a.id}>{when(a.submitted_at)}: {a.score} out of {a.total}, {a.passed ? 'passed' : 'not passed'}.</li>
            ))}
          </ul>
        )}
      </section>
    </>
  )
}
