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
      <PageHeading title={`Assessment: ${data.topic_title}`} eyebrow={`Assessment · pass mark ${data.pass_mark_percent}%`}>Assessment: {data.topic_title}</PageHeading>

      {result ? (
        <section aria-labelledby="result-heading" className="pop-in">
          <div className={`card p-6 sm:p-8 mb-8 shadow-[6px_6px_0_var(--shadow)] ${result.passed ? '!bg-[var(--ok-bg)]' : '!bg-[var(--warn-bg)]'}`}>
          <p aria-hidden="true" className="display text-6xl sm:text-7xl mb-2">{result.score}<span className="text-muted text-4xl sm:text-5xl">/{result.total}</span></p>
          <h2 id="result-heading" ref={resultRef} tabIndex={-1} className="h2">
            Your result: {result.score} out of {result.total} ({result.percent} percent). {result.passed ? 'Passed.' : 'Not passed yet.'}
          </h2>
          <p>
            The pass mark is {result.pass_mark_percent} percent.{' '}
            {result.passed ? 'This topic is now marked as completed and your result is saved.' : 'Your result is saved. Review the explanations below, then try again.'}
          </p>
          </div>
          <h3 className="h3">Review of each question</h3>
          <ol className="space-y-4">
            {result.review.map((r, i) => (
              <li key={r.question_id} className={`notice ${r.is_correct ? 'notice-ok' : 'notice-bad'}`} data-reveal>
                <p className="font-bold">Question {i + 1}: {r.is_correct ? 'Correct.' : 'Not correct.'}</p>
                <p>{r.prompt}</p>
                <p>Your answer: {r.your_answer}.</p>
                <p>Correct answer: <span data-testid="correct-answer">{r.correct_answer}</span>.</p>
                <p className="mt-1">Explanation: {r.explanation}</p>
              </li>
            ))}
          </ol>
          <p className="mt-8 flex flex-wrap gap-3">
            <button type="button" onClick={retake} className="btn btn-primary">Take the assessment again</button>
            <Link className="btn btn-outline" to={`/topics/${data.topic_id}`}>Back to the lesson</Link>
            <Link className="btn btn-outline" to="/">Go to dashboard</Link>
          </p>
        </section>
      ) : (
        <>
          <p className="mb-8 text-lg text-muted max-w-3xl">
            {data.questions.length} questions. Pass mark {data.pass_mark_percent} percent. Answers are marked only when you submit. You can move between questions with Tab.
          </p>
          <form ref={formRef} onSubmit={submit} noValidate aria-label={`Assessment for ${data.topic_title}`}>
            <ol className="space-y-6 max-w-3xl">
              {data.questions.map((q, i) => (
                <li key={q.id} id={`assess-item-${i}`} tabIndex={-1} onFocus={cursor.onFocusItem(i)} className="card p-5 sm:p-6">
                  <QuestionField q={q} number={i + 1} idPrefix="assess" value={answers[q.id] ?? ''}
                    onChange={(v) => { setAnswers((a) => ({ ...a, [q.id]: v })); setConfirmUnanswered(false) }} />
                </li>
              ))}
            </ol>
            {confirmUnanswered && unanswered.length > 0 && (
              <div ref={warnRef} data-testid="unanswered-warning" tabIndex={-1} role="group" aria-labelledby="unanswered-text unanswered-next" className="mt-5 notice notice-warn pop-in">
                <p id="unanswered-text" className="font-semibold">
                  You have not answered question{unanswered.length > 1 ? 's' : ''} {unanswered.join(', ')}. Unanswered questions are marked wrong.
                </p>
                <p id="unanswered-next">Press "Submit anyway" to submit now, or go back and answer them.</p>
              </div>
            )}
            {err && <p className="mt-3 font-semibold text-[var(--bad)]">{err}</p>}
            <button type="submit" aria-disabled={busy} data-busy={busy} className="mt-6 btn btn-primary">
              {busy ? 'Submitting…' : confirmUnanswered && unanswered.length ? 'Submit anyway' : 'Submit assessment'}
            </button>
          </form>
        </>
      )}

      <section aria-labelledby="attempts-heading" className="mt-12 card-soft p-5 max-w-3xl">
        <h2 id="attempts-heading" className="h3">Previous attempts</h2>
        {data.attempts.length === 0 ? (
          <p>No previous attempts.</p>
        ) : (
          <ul className="prose-list">
            {data.attempts.map((a) => (
              <li key={a.id}>{when(a.submitted_at)}: {a.score} out of {a.total}, {a.passed ? 'passed' : 'not passed'}.</li>
            ))}
          </ul>
        )}
      </section>
    </>
  )
}
