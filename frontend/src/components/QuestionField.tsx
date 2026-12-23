import type { Question } from '../lib/types'

/** One question as an accessible form control: radio group for MCQ, labelled text input for numeric. */
export function QuestionField({
  q, value, onChange, idPrefix, number,
}: { q: Question; value: string; onChange: (v: string) => void; idPrefix: string; number: number }) {
  const legendId = `${idPrefix}-q${q.id}-prompt`
  if (q.qtype === 'mcq') {
    return (
      <fieldset className="mb-3">
        <legend id={legendId} className="font-bold text-lg mb-3">Question {number}: {q.prompt}</legend>
        <ul className="grid gap-2">
          {q.options!.map((o) => (
            <li key={o.id}>
              <label className="option">
                <input type="radio" name={`${idPrefix}-q${q.id}`} value={o.id} checked={value === o.id} onChange={() => onChange(o.id)} />
                <span>{o.text}</span>
              </label>
            </li>
          ))}
        </ul>
      </fieldset>
    )
  }
  const inputId = `${idPrefix}-q${q.id}-input`
  const hintId = `${inputId}-hint`
  return (
    <div className="mb-3">
      <p id={legendId} className="font-bold text-lg mb-3">Question {number}: {q.prompt}</p>
      <label htmlFor={inputId} className="label">Your answer{q.unit ? ` (unit: ${q.unit})` : ''}</label>
      <p id={hintId} className="hint mb-2">Type a number only, for example 12, or minus 2.5 typed as -2.5.</p>
      <input
        id={inputId} type="text" inputMode="decimal" autoComplete="off" value={value}
        onChange={(e) => onChange(e.target.value)} aria-describedby={`${legendId} ${hintId}`}
        className="field !w-56"
      />
    </div>
  )
}
