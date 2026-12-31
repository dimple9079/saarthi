import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { PageHeading, useAnnounce } from '../lib/a11y'
import { api, ApiError } from '../lib/api'
import { useApi } from '../lib/useApi'
import type { AssessmentSet, AttemptResult } from '../lib/types'
import { Breadcrumbs, ErrorMessage, Loading } from '../components/Status'
import { QuestionField } from '../components/QuestionField'
import { QuestionAnswerReview } from '../components/QuestionAnswerReview'
import { usePageCommands, useVoice, useVoiceContext } from '../lib/voice/VoiceProvider'
import { spokenOptionsText, spokenQuestionText } from '../lib/voice/questionAnswer'
import { useQuestionCursor } from '../lib/voice/useQuestionCursor'
import { useAnswerConfirmation } from '../lib/voice/useAnswerConfirmation'
import { useAuth } from '../lib/auth'
import { say, type VoiceLang } from '../lib/voice/messages'
import {
  clearAssessmentSubmissionKey,
  getAssessmentSubmissionKey,
  storeNewAssessmentSubmissionKey,
} from '../lib/assessmentSubmission'
import { clearDraftBackup, mergeRestoredDraft, readDraftBackup, writeDraftBackup } from '../lib/assessmentDraftBackup'
import { reply } from '../lib/voice/replies'
import { emitWorkflowStepComplete } from '../lib/voice/workflow'

const when = (iso: string) => new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })

export default function AssessmentPage() {
  const { topicId } = useParams()
  const { user } = useAuth()
  const userId = user?.id ?? null
  const announce = useAnnounce()
  const [reload, setReload] = useState(0)
  const { data, error, loading } = useApi<AssessmentSet>(`/api/topics/${topicId}/assessment?r=${reload}`)
  const dataTopicId = data?.topic_id
  const [answers, setAnswers] = useState<Record<number, string>>({})
  const [result, setResult] = useState<AttemptResult | null>(null)
  const [confirmUnanswered, setConfirmUnanswered] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  type DraftState = 'loading' | 'ready' | 'saving' | 'error' | 'conflict'
  const [draftStateEntry, setDraftStateEntry] = useState<{ key: string; state: DraftState }>({ key: '', state: 'loading' })
  const [draftError, setDraftError] = useState<string | null>(null)
  // Persistent "not saved yet" notice while background saves keep failing; announced once, not on every retry.
  const [unsavedNotice, setUnsavedNotice] = useState<string | null>(null)
  const unsavedNoticeRef = useRef<string | null>(null)
  const [draftErrorKind, setDraftErrorKind] = useState<'restore' | 'save'>('restore')
  const [draftVersion, setDraftVersion] = useState<number | null>(null)
  const [submissionKey, setSubmissionKey] = useState<string | null>(null)
  const [draftReload, setDraftReload] = useState(0)
  const [saveRevision, setSaveRevision] = useState(0)
  const savedAnswersRef = useRef<string | null>(null)
  const saveInFlightRef = useRef(false)
  const mountedRef = useRef(true)
  const voiceSubmissionRef = useRef(false)
  const draftRequestKey = `${user?.id ?? ''}:${topicId ?? ''}:${draftReload}:${reload}`
  const draftState = draftStateEntry.key === draftRequestKey ? draftStateEntry.state : 'loading'
  const setDraftState = useCallback(
    (state: DraftState) => setDraftStateEntry({ key: draftRequestKey, state }),
    [draftRequestKey],
  )
  const resultRef = useRef<HTMLHeadingElement>(null)
  const resultReviewIndex = useRef(-1)
  const resultReviewRefs = useRef<Array<HTMLLIElement | null>>([])
  const warnRef = useRef<HTMLDivElement>(null)
  // The unanswered warning is focused (tabIndex -1) as a named group rather than role="alert": with both, Orca read it three times;
  // as a plain div, Orca read nothing on focus. Verified in Orca 2026-12-23.

  const { tell } = useVoice()
  const voiceLanguage = (user?.voice_response_language ?? 'en') as VoiceLang
  const cursor = useQuestionCursor(data?.questions.length ?? 0, 'assess', voiceLanguage)
  useVoiceContext({
    page: 'assessment',
    topic_id: topicId ? Number(topicId) : undefined,
    topic_title: data?.topic_title,
    question_index: cursor.currentIndex(),
    question_count: data?.questions.length ?? 0,
    assessment_state: result ? 'submitted' : 'in_progress',
  })
  const voiceAnswers = useAnswerConfirmation(data?.questions ?? [], voiceLanguage)
  const formRef = useRef<HTMLFormElement>(null)

  const currentAnswerSummary = (question: AssessmentSet['questions'][number]) => {
    const raw = answers[question.id]?.trim()
    if (!raw) return reply('not_answered_yet', voiceLanguage)
    if (question.qtype === 'mcq' && question.options?.length) {
      const opt = question.options.find((o) => o.id?.toLowerCase() === raw.toLowerCase())
      return opt ? reply('current_option', voiceLanguage, opt.id.toUpperCase(), opt.text) : reply('current_answer', voiceLanguage, raw)
    }
    return reply('current_answer', voiceLanguage, raw)
  }

  const readCurrentQuestion = (status: string) => {
    const index = cursor.currentIndex()
    const question = data?.questions[index]
    return question ? `${status} ${spokenQuestionText(question, index + 1, voiceLanguage)} ${currentAnswerSummary(question)}`.trim() : status
  }

  function moveResultReview(direction: -1 | 1) {
    if (!result?.review.length) return reply('already_submitted', voiceLanguage)
    const next = Math.max(0, Math.min(result.review.length - 1, resultReviewIndex.current + direction))
    resultReviewIndex.current = next
    const item = result.review[next]
    resultReviewRefs.current[next]?.focus()
    return `Question ${next + 1} of ${result.review.length}. ${item.is_correct ? 'Correct.' : 'Not correct.'} ${item.prompt}. Your answer: ${item.your_answer}. Correct answer: ${item.correct_answer}. Explanation: ${item.explanation}`
  }

  function repeatResultReview() {
    if (!result) return ''
    if (resultReviewIndex.current < 0 || !result.review.length) {
      return `Your result: ${result.score} out of ${result.total}. ${result.percent} percent. ${result.passed ? 'You passed.' : 'You did not pass.'} There are ${result.review.length} questions to review. Say next question to begin.`
    }
    const index = resultReviewIndex.current
    const item = result.review[index]
    return `Question ${index + 1} of ${result.review.length}. ${item.is_correct ? 'Correct.' : 'Not correct.'} ${item.prompt}. Your answer: ${item.your_answer}. Correct answer: ${item.correct_answer}. Explanation: ${item.explanation}`
  }

  function proposeVoiceAnswer(value: string, optionOnly: boolean) {
    const index = cursor.currentIndex()
    cursor.focus(index)
    return voiceAnswers.propose(index, value, optionOnly)
  }

  usePageCommands({
    next_question: () => result ? moveResultReview(1) : voiceAnswers.pending
      ? reply('pending_answer_first', voiceLanguage, voiceAnswers.pending.questionNumber)
      : readCurrentQuestion(cursor.next()),
    previous_question: () => result ? moveResultReview(-1) : voiceAnswers.pending
      ? reply('pending_answer_first', voiceLanguage, voiceAnswers.pending.questionNumber)
      : readCurrentQuestion(cursor.previous()),
    read_options: () => {
      if (result) return reply('already_submitted', voiceLanguage)
      const index = cursor.currentIndex()
      const question = data?.questions[index]
      return question ? spokenOptionsText(question, index + 1, voiceLanguage) : say('answer_no_active', voiceLanguage)
    },
    repeat: () => result ? repeatResultReview() : voiceAnswers.pending
      ? reply('heard_pending', voiceLanguage, voiceAnswers.pending.spoken, voiceAnswers.pending.questionNumber)
      : (() => {
        const index = cursor.currentIndex()
        const question = data?.questions[index]
        return question ? `${spokenQuestionText(question, index + 1, voiceLanguage)} ${currentAnswerSummary(question)}` : cursor.itemText()
      })(),
    select_option: (option) => (result ? reply('already_submitted', voiceLanguage) : proposeVoiceAnswer(option ?? '', true)),
    dictate_answer: (answer) => (result ? reply('already_submitted', voiceLanguage) : proposeVoiceAnswer(answer ?? '', false)),
    confirm_answer: () => result ? reply('already_submitted', voiceLanguage) : voiceAnswers.confirm(),
    correct_answer: (answer) => result ? reply('already_submitted', voiceLanguage) : voiceAnswers.correct(answer ?? ''),
    cancel_answer: voiceAnswers.cancel,
    edit_answer: () => {
      if (result) return reply('already_submitted', voiceLanguage)
      const index = cursor.currentIndex()
      const question = data?.questions[index]
      if (!question) return reply('no_question_to_edit', voiceLanguage)
      if (voiceAnswers.pending) voiceAnswers.cancel()
      if (question.qtype === 'mcq') document.getElementsByName(`assess-q${question.id}`)[0]?.focus()
      else document.getElementById(`assess-q${question.id}-input`)?.focus()
      return reply('answer_field_focused', voiceLanguage, index + 1)
    },
    help: () => say('answer_help', voiceLanguage),
    ...(!result ? {
      // Spoken before "yes": one confirmation that already names any unanswered questions.
      confirmation_prompt: () => {
        if (!data) return ''
        const missing = data.questions.filter((q) => !answers[q.id]?.trim()).map((q) => data.questions.indexOf(q) + 1)
        if (!missing.length) return reply('confirm_all_answered', voiceLanguage, data.questions.length)
        return reply('confirm_unanswered', voiceLanguage, missing)
      },
      submit: () => {
        if (draftState === 'saving') {
          return reply('saving_answers_wait', voiceLanguage)
        }
        if (draftState !== 'ready' && !(draftState === 'error' && draftErrorKind === 'save')) {
          return draftError ?? reply('draft_not_ready', voiceLanguage)
        }
        // Single authoritative owner: submit() announces and speaks the exact outcome once.
        voiceSubmissionRef.current = true
        formRef.current?.requestSubmit()
        return ''
      },
    } : {}),
  })

  useEffect(() => {
    if (result) {
      resultReviewIndex.current = -1
      resultReviewRefs.current = []
      resultRef.current?.focus()
    }
  }, [result])
  useEffect(() => { if (confirmUnanswered) warnRef.current?.focus() }, [confirmUnanswered])
  useEffect(() => {
    if (!topicId || !dataTopicId || !userId) return
    let active = true
    api.get<{ answers: Record<number, string>; version: number | null }>(`/api/topics/${topicId}/assessment/draft`)
      .then((draft) => {
        if (!active) return
        const restored = Object.fromEntries(Object.entries(draft.answers).map(([k, v]) => [Number(k), v]))
        // Unsaved answers kept on this device (e.g. typed while offline) are restored on top of the same version.
        const merged = mergeRestoredDraft({ answers: restored, version: draft.version }, readDraftBackup(userId, Number(topicId)))
        setAnswers(merged.answers)
        savedAnswersRef.current = JSON.stringify(restored)
        setDraftVersion(draft.version)
        setSubmissionKey(getAssessmentSubmissionKey(userId, Number(topicId)))
        setDraftError(null)
        setDraftState('ready')
        const count = Object.values(draft.answers).filter((v) => v?.trim()).length
        if (merged.restoredUnsaved) announce('Restored answers from this device that had not been saved yet. Saving them now.')
        else if (count) announce(`Your saved assessment draft was restored with ${count} ${count === 1 ? "answer" : "answers"}.`)
      })
      .catch((e: unknown) => {
        if (!active) return
        const message = e instanceof Error ? e.message : 'Could not restore your saved assessment.'
        setDraftError(message)
        setDraftErrorKind('restore')
        setDraftState('error')
        announce(message, 'assertive')
      })
    return () => { active = false }
  }, [topicId, dataTopicId, draftReload, reload, userId, announce, setDraftState])

  // Keep a device-local copy of answers that the server has not confirmed yet.
  useEffect(() => {
    if (!userId || !topicId || result || draftState === 'loading') return
    if (JSON.stringify(answers) === savedAnswersRef.current) clearDraftBackup(userId, Number(topicId))
    else writeDraftBackup(userId, Number(topicId), answers, draftVersion)
  }, [answers, draftState, draftVersion, result, topicId, userId])

  // After a failed save (usually a dropped connection), retry when the browser is back online and every 10 s.
  useEffect(() => {
    if (draftState !== 'error' || draftErrorKind !== 'save') return
    const retry = () => { setDraftError(null); setDraftState('ready') }
    window.addEventListener('online', retry)
    const timer = window.setTimeout(retry, 10_000)
    return () => { window.removeEventListener('online', retry); window.clearTimeout(timer) }
  }, [draftState, draftErrorKind, setDraftState])
  // If restoring failed (offline when the page opened), retry automatically when the connection returns.
  useEffect(() => {
    if (draftState !== 'error' || draftErrorKind !== 'restore') return
    const retry = () => setDraftReload((n) => n + 1)
    window.addEventListener('online', retry)
    return () => window.removeEventListener('online', retry)
  }, [draftState, draftErrorKind])

  useEffect(() => {
    if (draftState !== 'ready' || !topicId || result) return
    const snapshot = answers
    const serialized = JSON.stringify(snapshot)
    if (serialized === savedAnswersRef.current) return
    const timer = window.setTimeout(() => {
      if (saveInFlightRef.current) return
      saveInFlightRef.current = true
      setDraftState('saving')
      api.put<{ answers: Record<number, string>; version: number }>(`/api/topics/${topicId}/assessment/draft`, {
        answers: snapshot,
        expected_version: draftVersion,
      }).then((saved) => {
        if (!mountedRef.current) return
        savedAnswersRef.current = serialized
        setDraftVersion(saved.version)
        setDraftError(null)
        if (unsavedNoticeRef.current) announce('Your assessment answers are saved again.')
        unsavedNoticeRef.current = null
        setUnsavedNotice(null)
        setErr(null)
        setDraftState('ready')
      }).catch((e: unknown) => {
        if (!mountedRef.current) return
        const conflict = e instanceof ApiError && e.status === 409
        const message = conflict
          ? 'This assessment draft changed in another session. Your answers are still on this screen and were not saved over it.'
          : `Your latest answers are not saved to the server yet. They are kept on this device and SAARTHI will retry automatically. ${e instanceof Error ? e.message : ''}`.trim()
        setDraftError(message)
        setDraftErrorKind('save')
        if (conflict) announce(message, 'assertive')
        else {
          if (!unsavedNoticeRef.current) announce(message, 'assertive')
          unsavedNoticeRef.current = message
          setUnsavedNotice(message)
        }
        setDraftState(conflict ? 'conflict' : 'error')
      }).finally(() => {
        saveInFlightRef.current = false
        if (mountedRef.current) setSaveRevision((n) => n + 1)
      })
    }, 500)
    return () => window.clearTimeout(timer)
  }, [answers, draftState, draftVersion, topicId, result, saveRevision, announce, setDraftState])

  useEffect(() => {
    mountedRef.current = true
    return () => { mountedRef.current = false }
  }, [])

  if (loading && (!data || data.topic_id !== Number(topicId))) return <Loading what="assessment" />
  if (error || !data || data.topic_id !== Number(topicId)) {
    return <ErrorMessage error={error ?? new ApiError(404, 'Assessment could not be loaded.')} />
  }

  const unanswered = data.questions.filter((q) => !answers[q.id]?.trim()).map((q) => data.questions.indexOf(q) + 1)
  const saveFailedOnly = draftState === 'error' && draftErrorKind === 'save'
  const formVisible = draftState === 'ready' || draftState === 'saving' || draftState === 'conflict' || saveFailedOnly
  const canSubmit = draftState === 'ready' || saveFailedOnly

  async function submit(e?: React.FormEvent) {
    e?.preventDefault()
    if (busy) return
    if (voiceAnswers.pending) {
      const message = 'Confirm, edit, or discard the dictated answer before submitting the assessment.'
      setErr(message)
      if (!tell(message, voiceSubmissionRef.current)) announce(message, 'assertive')
      voiceSubmissionRef.current = false
      return
    }
    // A failed background save does not block submission: the submission itself carries every answer.
    if ((draftState !== 'ready' && !saveFailedOnly) || !submissionKey) {
      const message = draftError ?? 'Your saved answers are not ready yet. Restore or save the draft before submitting.'
      setErr(message)
      if (!tell(message, voiceSubmissionRef.current)) announce(message, 'assertive')
      voiceSubmissionRef.current = false
      return
    }
    // A voice submission has already been confirmed with "yes" after hearing the unanswered questions.
    if (unanswered.length && !confirmUnanswered && !voiceSubmissionRef.current) {
      setConfirmUnanswered(true)
      const message = `Questions ${unanswered.join(', ')} are unanswered. Answer them, or say submit again and confirm to submit anyway.`
      if (!tell(message, voiceSubmissionRef.current)) announce(message, 'assertive')
      voiceSubmissionRef.current = false
      return
    }
    setBusy(true)
    setErr(null)
    try {
      const r = await api.post<AttemptResult>(`/api/topics/${data!.topic_id}/assessment`, {
        answers,
        submission_key: submissionKey,
      })
      setResult(r)
      setConfirmUnanswered(false)
      emitWorkflowStepComplete('open_assessment', data!.topic_id)
      clearDraftBackup(user!.id, data!.topic_id)
      savedAnswersRef.current = JSON.stringify(answers)
      try {
        clearAssessmentSubmissionKey(user!.id, data!.topic_id)
        setSubmissionKey(null)
      } catch (e) {
        const message = e instanceof Error ? e.message : 'Could not clear the assessment retry key.'
        setErr(message)
      }
      const mistakes = r.review
        .map((item, i) => ({ item, number: i + 1 }))
        .filter(({ item }) => !item.is_correct)
      const mistakeSummary = mistakes.length
        ? reply('assessment_missed', voiceLanguage, mistakes.map(({ item, number }) => reply('missed_item', voiceLanguage, number, item.correct_answer)))
        : reply('all_correct', voiceLanguage)
      const message = `${reply('assessment_result', voiceLanguage, r.score, r.total, r.percent, r.passed)} ${mistakeSummary}`
      if (!tell(message, voiceSubmissionRef.current)) announce(message)
      voiceSubmissionRef.current = false
    } catch (e) {
      const m = e instanceof ApiError ? e.message : 'Could not submit the assessment.'
      setErr(m)
      if (!tell(m, voiceSubmissionRef.current)) announce(m, 'assertive')
      voiceSubmissionRef.current = false
    } finally {
      setBusy(false)
    }
  }

  async function reconcileDraft(keepCurrent: boolean) {
    if (!topicId) return
    try {
      const latest = await api.get<{ answers: Record<number, string>; version: number | null }>(`/api/topics/${topicId}/assessment/draft`)
      const restored = Object.fromEntries(Object.entries(latest.answers).map(([k, v]) => [Number(k), v]))
      if (!keepCurrent) {
        setAnswers(restored)
        savedAnswersRef.current = JSON.stringify(restored)
      } else {
        savedAnswersRef.current = JSON.stringify(restored)
      }
      setDraftVersion(latest.version)
      setDraftError(null)
      setDraftState('ready')
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Could not reload the saved assessment.'
      setDraftError(message)
      setDraftErrorKind('restore')
      setDraftState('error')
      announce(message, 'assertive')
    }
  }

  function retake() {
    try {
      setSubmissionKey(storeNewAssessmentSubmissionKey(user!.id, data!.topic_id))
      setErr(null)
      setAnswers({})
      savedAnswersRef.current = null
      setResult(null)
      setReload((n) => n + 1)
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Could not start a new assessment attempt.'
      setErr(message)
      announce(message, 'assertive')
    }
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
          {err && <p role="alert" className="mt-3 font-semibold text-[var(--bad)]">{err}</p>}
          </div>
          <h3 className="h3">Review of each question</h3>
          <ol className="space-y-4">
            {result.review.map((r, i) => (
              <li key={r.question_id} ref={(el) => { resultReviewRefs.current[i] = el }} tabIndex={-1} aria-label={`Question ${i + 1} result`} className={`notice ${r.is_correct ? 'notice-ok' : 'notice-bad'}`} data-reveal>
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
          <section className="atlas-panel mb-8 p-5 sm:p-6 max-w-3xl" aria-label="Assessment instructions">
            <p className="text-lg">
              {data.questions.length} questions. Pass mark {data.pass_mark_percent} percent. Answers are marked only when you submit. You can move between questions with Tab.
            </p>
          </section>
          {draftState === 'loading' && <p role="status" className="notice notice-info mb-6">Restoring your saved answers before opening the assessment.</p>}
          {draftState === 'saving' && <p role="status" className="notice notice-info mb-6">Saving your assessment answers. Submission will be available when saving finishes.</p>}
          {unsavedNotice && draftState !== 'conflict' && (
            <section aria-labelledby="unsaved-heading" className="notice notice-warn mb-6 max-w-3xl">
              <h2 id="unsaved-heading" className="font-bold">Answers not saved to the server yet</h2>
              <p className="my-2">{unsavedNotice}</p>
              <button type="button" className="btn btn-outline btn-sm" aria-disabled={draftState === 'saving'}
                onClick={() => { if (draftState === 'error') { setDraftError(null); setDraftState('ready') } }}>
                Retry saving now
              </button>
            </section>
          )}
          {((draftState === 'error' && draftErrorKind === 'restore') || draftState === 'conflict') && (
            <section aria-labelledby="draft-recovery-heading" className="notice notice-warn mb-6 max-w-3xl">
              <h2 id="draft-recovery-heading" className="font-bold">Assessment draft needs attention</h2>
              <p role="alert" className="my-2">{draftError}</p>
              {draftState === 'conflict' ? (
                <div className="flex flex-wrap gap-3">
                  <button type="button" className="btn btn-outline" onClick={() => reconcileDraft(false)}>Load the saved draft</button>
                  <button type="button" className="btn btn-primary" onClick={() => reconcileDraft(true)}>Keep my answers and overwrite the saved draft</button>
                </div>
              ) : (
                <button
                  type="button"
                  className="btn btn-outline mt-2"
                  onClick={() => {
                    if (draftErrorKind === 'save') {
                      setDraftError(null)
                      setDraftState('ready')
                    } else {
                      setDraftReload((n) => n + 1)
                    }
                  }}
                >
                  {draftErrorKind === 'save' ? 'Retry saving my current answers' : 'Retry restoring the draft'}
                </button>
              )}
            </section>
          )}
          {formVisible && <form ref={formRef} onSubmit={submit} noValidate aria-label={`Assessment for ${data.topic_title}`}>
            <ol className="space-y-6 max-w-3xl">
              {data.questions.map((q, i) => (
                <li key={q.id} id={`assess-item-${i}`} tabIndex={-1} onFocus={cursor.onFocusItem(i)} className="card atlas-question p-5 sm:p-6">
                  <QuestionField q={q} number={i + 1} idPrefix="assess" value={answers[q.id] ?? ''}
                    onChange={(v) => { setAnswers((a) => ({ ...a, [q.id]: v })); setConfirmUnanswered(false) }} />
                  {voiceAnswers.pending?.questionId === q.id && (
                    <QuestionAnswerReview
                      candidate={voiceAnswers.pending}
                      onConfirm={() => announce(voiceAnswers.confirm())}
                      onEdit={() => {
                        announce(voiceAnswers.cancel())
                        if (q.qtype === 'mcq') document.getElementsByName(`assess-q${q.id}`)[0]?.focus()
                        else document.getElementById(`assess-q${q.id}-input`)?.focus()
                      }}
                      onCancel={() => announce(voiceAnswers.cancel())}
                    />
                  )}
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
            {err && <p role="alert" className="mt-3 font-semibold text-[var(--bad)]">{err}</p>}
            <button type="submit" aria-disabled={busy || !canSubmit} data-busy={busy || !canSubmit} className="mt-6 btn btn-primary">
              {busy ? 'Submitting…' : confirmUnanswered && unanswered.length ? 'Submit anyway' : 'Submit assessment'}
            </button>
          </form>}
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
