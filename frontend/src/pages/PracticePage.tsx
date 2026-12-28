import { useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { PageHeading, useAnnounce } from '../lib/a11y'
import { api, ApiError } from '../lib/api'
import { useApi } from '../lib/useApi'
import type { CheckResult, PracticeSet } from '../lib/types'
import type { VoiceAnswerCandidate } from '../lib/voice/questionAnswer'
import { spokenOptionsText, spokenQuestionText } from '../lib/voice/questionAnswer'
import { Breadcrumbs, ErrorMessage, Loading } from '../components/Status'
import { QuestionField } from '../components/QuestionField'
import { usePageCommands, useVoice } from '../lib/voice/VoiceProvider'
import { useQuestionCursor } from '../lib/voice/useQuestionCursor'
import { useAuth } from '../lib/auth'
import { say, type VoiceLang } from '../lib/voice/messages'
import { QuestionAnswerReview } from '../components/QuestionAnswerReview'
import { useAnswerConfirmation } from '../lib/voice/useAnswerConfirmation'

export default function PracticePage() {
  const { topicId } = useParams()
  const { user } = useAuth()
  const announce = useAnnounce()
  const { data, error, loading } = useApi<PracticeSet>(`/api/topics/${topicId}/practice`)
  const voiceLanguage = (user?.voice_response_language ?? 'en') as VoiceLang
  const cursor = useQuestionCursor(data?.questions.length ?? 0, 'practice')
  const voiceAnswers = useAnswerConfirmation(data?.questions ?? [], voiceLanguage)
  const forms = useRef<(HTMLFormElement | null)[]>([])
  const voiceChecks = useRef<boolean[]>([])
  // Latest checked result per question, so a voice user hears where they are and when practice is finished.
  const checked = useRef<(boolean | undefined)[]>([])

  function progressAfterCheck(index: number, correct: boolean) {
    checked.current[index] = correct
    const total = data?.questions.length ?? 0
    const done = checked.current.filter((v) => v !== undefined).length
    if (done >= total) return practiceSummary()
    return index < total - 1 ? 'Say next question to continue.' : `Questions ${unchecked().join(', ')} are not checked yet.`
  }
  function unchecked() {
    return (data?.questions ?? []).map((_, i) => i + 1).filter((n) => checked.current[n - 1] === undefined)
  }
  function practiceSummary() {
    const total = data?.questions.length ?? 0
    const right = checked.current.filter((v) => v === true).length
    return `Practice complete. You got ${right} of ${total} correct. Say take the assessment, say repeat to hear a question again, or say go back to return to the lesson.`
  }

  function proposeVoiceAnswer(value: string, optionOnly: boolean) {
    const index = cursor.currentIndex()
    cursor.focus(index)
    return voiceAnswers.propose(index, value, optionOnly)
  }

  const readCurrentQuestion = (status: string) => {
    const index = cursor.currentIndex()
    const question = data?.questions[index]
    return question ? `${status} ${spokenQuestionText(question, index + 1, voiceLanguage)}`.trim() : status
  }

  usePageCommands({
    next_question: () => {
      if (voiceAnswers.pending) return `Question ${voiceAnswers.pending.questionNumber} has an unconfirmed dictated answer. Confirm, correct, or cancel it first.`
      const total = data?.questions.length ?? 0
      if (total && cursor.currentIndex() >= total - 1) {
        const left = unchecked()
        return left.length ? `This is the last question. Questions ${left.join(', ')} are not checked yet. Say previous question to go back.` : practiceSummary()
      }
      return readCurrentQuestion(cursor.next())
    },
    previous_question: () => voiceAnswers.pending
      ? `Question ${voiceAnswers.pending.questionNumber} has an unconfirmed dictated answer. Confirm, correct, or cancel it first.`
      : readCurrentQuestion(cursor.previous()),
    read_options: () => {
      const index = cursor.currentIndex()
      const question = data?.questions[index]
      return question ? spokenOptionsText(question, index + 1, voiceLanguage) : say('answer_no_active', voiceLanguage)
    },
    repeat: () => voiceAnswers.pending
      ? `I heard ${voiceAnswers.pending.spoken} for question ${voiceAnswers.pending.questionNumber}. Say confirm answer, correct answer is followed by your correction, or cancel answer.`
      : (() => {
        const index = cursor.currentIndex()
        const question = data?.questions[index]
        return question ? spokenQuestionText(question, index + 1, voiceLanguage) : cursor.itemText()
      })(),
    select_option: (option) => proposeVoiceAnswer(option ?? '', true),
    dictate_answer: (answer) => proposeVoiceAnswer(answer ?? '', false),
    confirm_answer: voiceAnswers.confirm,
    correct_answer: (answer) => voiceAnswers.correct(answer ?? ''),
    cancel_answer: voiceAnswers.cancel,
    edit_answer: () => {
      const index = cursor.currentIndex()
      const question = data?.questions[index]
      if (!question) return 'There is no active question to edit.'
      if (voiceAnswers.pending) voiceAnswers.cancel()
      if (question.qtype === 'mcq') document.getElementsByName(`practice-q${question.id}`)[0]?.focus()
      else document.getElementById(`practice-q${question.id}-input`)?.focus()
      return `Question ${index + 1}: answer field focused.`
    },
    check_answer: () => {
      if (voiceAnswers.pending) return 'Confirm or cancel the dictated answer before checking this question.'
      const index = cursor.currentIndex()
      const form = forms.current[index]
      if (!form) return 'There is no question to check.'
      voiceChecks.current[index] = true
      form.requestSubmit()
      return `Checking answer to question ${index + 1}.`
    },
    help: () => say('answer_help', voiceLanguage),
  })
  if (loading && !data) return <Loading what="practice questions" />
  if (error || !data) return <ErrorMessage error={error!} />
  return (
    <>
      <Breadcrumbs items={[{ label: 'Dashboard', to: '/' }, { label: data.topic_title, to: `/topics/${data.topic_id}` }, { label: 'Practice' }]} />
      <PageHeading title={`Practice: ${data.topic_title}`} eyebrow="Practice · does not affect your score">Practice: {data.topic_title}</PageHeading>
      <section className="atlas-panel mb-8 p-5 sm:p-6 max-w-3xl" aria-label="Practice instructions">
        <p className="text-lg">
          {data.questions.length} practice questions. Check each answer to hear whether it is right and why. Practice does not affect your assessment score.
        </p>
      </section>
      <ol className="space-y-6 max-w-3xl">
        {data.questions.map((q, i) => (
          <li key={q.id} id={`practice-item-${i}`} tabIndex={-1} onFocus={cursor.onFocusItem(i)} className="rounded-[1.25rem]" data-reveal>
            <PracticeItem
              q={q}
              number={i + 1}
              index={i}
              voiceCandidate={voiceAnswers.pending?.questionId === q.id ? voiceAnswers.pending : null}
              onConfirmVoiceAnswer={() => announce(voiceAnswers.confirm())}
              onEditVoiceAnswer={() => {
                announce(voiceAnswers.cancel())
                if (q.qtype === 'mcq') document.getElementsByName(`practice-q${q.id}`)[0]?.focus()
                else document.getElementById(`practice-q${q.id}-input`)?.focus()
              }}
              onCancelVoiceAnswer={() => announce(voiceAnswers.cancel())}
              voiceCheckRef={voiceChecks}
              afterCheck={progressAfterCheck}
              formRef={(el) => { forms.current[i] = el }}
            />
          </li>
        ))}
      </ol>
      <p className="mt-10 flex flex-wrap gap-3">
        <Link className="btn btn-primary" to={`/topics/${data.topic_id}/assessment`}>Go to the assessment for {data.topic_title}</Link>
        <Link className="btn btn-outline" to={`/topics/${data.topic_id}`}>Back to the lesson</Link>
      </p>
    </>
  )
}

function PracticeItem({
  q, number, index, voiceCandidate, onConfirmVoiceAnswer, onEditVoiceAnswer, onCancelVoiceAnswer,
  voiceCheckRef, formRef, afterCheck,
}: {
  q: PracticeSet['questions'][number]
  number: number
  index: number
  voiceCandidate: VoiceAnswerCandidate | null
  onConfirmVoiceAnswer: () => void
  onEditVoiceAnswer: () => void
  onCancelVoiceAnswer: () => void
  voiceCheckRef: { current: boolean[] }
  afterCheck: (index: number, correct: boolean) => string
  formRef: (el: HTMLFormElement | null) => void
}) {
  const announce = useAnnounce()
  const { tell } = useVoice()
  const [value, setValue] = useState('')
  const [result, setResult] = useState<CheckResult | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function check(e: React.FormEvent) {
    e.preventDefault()
    const fromVoice = !!voiceCheckRef.current[index]
    voiceCheckRef.current[index] = false
    if (voiceCandidate) {
      announce('Confirm, edit, or discard the dictated answer before checking it.', 'assertive')
      return
    }
    if (busy) return // button stays focusable (aria-disabled) so focus is never lost
    if (!value.trim()) {
      const message = `Question ${number}: please give an answer before checking.`
      setErr(message)
      if (!tell(message, fromVoice)) announce(message, 'assertive')
      return
    }
    setBusy(true)
    setErr(null)
    try {
      const r = await api.post<CheckResult>(`/api/practice/questions/${q.id}/check`, { response: value })
      setResult(r)
      const message = `Question ${number}: ${r.is_correct ? 'Correct.' : `Not correct. The correct answer is ${r.correct_answer}.`} ${r.explanation} ${afterCheck(index, r.is_correct)}`
      if (!tell(message, fromVoice)) announce(message)
    } catch (e) {
      const m = e instanceof ApiError ? e.message : 'Could not check the answer.'
      setErr(m)
      if (!tell(m, fromVoice)) announce(m, 'assertive')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form ref={formRef} onSubmit={check} className="card atlas-question p-5 sm:p-6 lift" aria-label={`Practice question ${number}`} noValidate>
      <QuestionField q={q} value={value} onChange={(v) => { setValue(v); setResult(null) }} idPrefix="practice" number={number} />
      {voiceCandidate && (
        <QuestionAnswerReview
          candidate={voiceCandidate}
          onConfirm={onConfirmVoiceAnswer}
          onEdit={onEditVoiceAnswer}
          onCancel={onCancelVoiceAnswer}
        />
      )}
      {q.last_result !== null && !result && (
        <p className="hint mb-3">Last time you answered this {q.last_result ? 'correctly' : 'incorrectly'}.</p>
      )}
      <button type="submit" aria-disabled={busy} data-busy={busy} className="btn btn-primary mt-2">
        {busy ? 'Checking…' : `Check answer to question ${number}`}
      </button>
      {err && <p role="alert" className="mt-3 font-semibold text-[var(--bad)]">{err}</p>}
      {result && (
        <div className={`mt-4 notice pop-in ${result.is_correct ? 'notice-ok' : 'notice-bad'}`}>
          <p className="font-bold flex items-center gap-2">
            <span aria-hidden="true" className={`grid place-items-center w-7 h-7 rounded-full text-[var(--bg)] ${result.is_correct ? 'bg-[var(--ok)]' : 'bg-[var(--bad)]'}`}>{result.is_correct ? '✓' : '✕'}</span>
            {result.is_correct ? 'Correct.' : 'Not correct.'}
          </p>
          <p>Your answer: {result.your_answer}. Correct answer: {result.correct_answer}.</p>
          <p className="mt-1">Explanation: {result.explanation}</p>
        </div>
      )}
    </form>
  )
}
