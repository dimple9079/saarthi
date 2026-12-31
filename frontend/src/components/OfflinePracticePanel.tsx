import { useState } from 'react'
import { useAnnounce } from '../lib/a11y'
import {
  enqueuePendingEvent,
  getOfflinePracticeDraft,
  gradeOfflineAnswer,
  saveOfflinePracticeDraft,
  type OfflineSavedQuestion,
} from '../lib/offline'

interface Props {
  userId: number
  topicId: number
  questions: OfflineSavedQuestion[]
}

export function OfflinePracticePanel({ userId, topicId, questions }: Props) {
  const announce = useAnnounce()
  const [index, setIndex] = useState(0)
  const [answers, setAnswers] = useState<Record<string, string>>(
    () => getOfflinePracticeDraft(userId, topicId)?.answers ?? {},
  )
  const [results, setResults] = useState<Record<string, { is_correct: boolean; provisional: true }>>({})

  if (!questions.length) return null
  const q = questions[index]
  const qKey = String(q.id)
  const currentAnswer = answers[qKey] ?? ''
  const currentResult = results[qKey]

  function updateAnswer(value: string) {
    const next = { ...answers, [qKey]: value }
    setAnswers(next)
    saveOfflinePracticeDraft(userId, topicId, next)
  }

  function checkProvisional() {
    if (!currentAnswer.trim()) return
    const key = `offline-q-${userId}-${q.id}-${currentAnswer.trim().toLowerCase()}`
    enqueuePendingEvent(userId, '/api/ai-teacher/teach/evaluate', {
      question_id: q.id,
      response: currentAnswer.trim(),
    }, key)
    if (q.correct_answer !== undefined) {
      const graded = gradeOfflineAnswer(
        { id: q.id, qtype: q.qtype, correct_answer: q.correct_answer, tolerance: q.tolerance },
        currentAnswer,
      )
      setResults((prev) => ({ ...prev, [qKey]: graded }))
      announce(`Provisional result (not server-confirmed): ${graded.is_correct ? 'Correct' : 'Incorrect'}. Queued for sync when online.`)
    } else {
      announce('Answer saved locally and queued for server grading when back online.')
    }
  }

  return (
    <section aria-labelledby="offline-practice-heading" className="atlas-panel p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="offline-practice-heading" className="h3 !mb-0">
          Offline practice (Question {index + 1} of {questions.length})
        </h2>
        <span className="chip chip-warn">PROVISIONAL · Not server-confirmed</span>
      </div>
      <p className="hint">
        Saved locally for offline study. Gemini AI Teacher and cloud grading require connectivity.
      </p>

      <fieldset className="card-soft p-4">
        <legend className="font-semibold mb-2">{q.prompt}</legend>
        {q.qtype === 'mcq' && q.options ? (
          <div className="space-y-2">
            {q.options.map((o) => (
              <label key={o.id} className="option">
                <input
                  type="radio"
                  name={`offline-q-${q.id}`}
                  value={o.id}
                  checked={currentAnswer === o.id}
                  onChange={(e) => updateAnswer(e.target.value)}
                />
                <span>{o.id.toUpperCase()}: {o.text}</span>
              </label>
            ))}
          </div>
        ) : (
          <div>
            <label htmlFor={`offline-num-${q.id}`} className="label">
              Your answer{q.unit ? ` (${q.unit})` : ''}
            </label>
            <input
              id={`offline-num-${q.id}`}
              type="text"
              className="field"
              value={currentAnswer}
              onChange={(e) => updateAnswer(e.target.value)}
            />
          </div>
        )}
      </fieldset>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="btn btn-outline btn-sm"
          disabled={index <= 0}
          onClick={() => {
            const prev = Math.max(0, index - 1)
            setIndex(prev)
            announce(`Question ${prev + 1} of ${questions.length}: ${questions[prev].prompt}`)
          }}
        >
          Previous question
        </button>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          disabled={!currentAnswer.trim()}
          onClick={checkProvisional}
        >
          Check answer (provisional)
        </button>
        <button
          type="button"
          className="btn btn-outline btn-sm"
          disabled={index >= questions.length - 1}
          onClick={() => {
            const next = Math.min(questions.length - 1, index + 1)
            setIndex(next)
            announce(`Question ${next + 1} of ${questions.length}: ${questions[next].prompt}`)
          }}
        >
          Next question
        </button>
      </div>

      {currentResult && (
        <p role="status" aria-live="polite" className="notice notice-warn">
          PROVISIONAL (not server-confirmed): {currentResult.is_correct ? 'Correct' : 'Incorrect'}. Saved and queued to sync when back online.
        </p>
      )}
    </section>
  )
}
