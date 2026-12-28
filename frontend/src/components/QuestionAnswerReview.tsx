import type { VoiceAnswerCandidate } from '../lib/voice/questionAnswer'

export function QuestionAnswerReview({
  candidate, onConfirm, onEdit, onCancel,
}: {
  candidate: VoiceAnswerCandidate
  onConfirm: () => void
  onEdit: () => void
  onCancel: () => void
}) {
  return (
    <section role="group" aria-label={`Review dictated answer for question ${candidate.questionNumber}`} className="notice notice-info my-3">
      <p>I heard: <strong>{candidate.spoken}</strong>. Review it before it is entered.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className="btn btn-primary btn-sm" onClick={onConfirm}>Confirm heard answer</button>
        <button type="button" className="btn btn-outline btn-sm" onClick={onEdit}>Edit answer instead</button>
        <button type="button" className="btn btn-outline btn-sm" onClick={onCancel}>Discard answer</button>
      </div>
    </section>
  )
}
