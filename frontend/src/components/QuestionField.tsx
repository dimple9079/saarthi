import type { Question } from '../lib/types'

/** One question as an accessible form control: radio group for MCQ, labelled text input for numeric. */
export function QuestionField({
  q, value, onChange, idPrefix, number,
}: { q: Question; value: string; onChange: (v: string) => void; idPrefix: string; number: number }) {
  const legendId = `${idPrefix}-q${q.id}-prompt`
  if (q.qtype === 'mcq') {
    return (
      <fieldset aria-labelledby={legendId} className="mb-3">
        <legend id={legendId} className="font-semibold mb-2">Question {number}: {q.prompt}</legend>
        <ul className="space-y-2">
          {q.options!.map((o) => (
            <li key={o.id}>
              <label className="flex items-start gap-2">
                <input type="radio" name={`${idPrefix}-q${q.id}`} value={o.id} checked={value === o.id} onChange={() => onChange(o.id)} className="mt-1" />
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
      <p id={legendId} className="font-semibold mb-2">Question {number}: {q.prompt}</p>
      <label htmlFor={inputId} className="block">Your answer{q.unit ? ` in ${q.unit}` : ''}</label>
      <p id={hintId} className="text-muted text-sm">Type a number only, for example 12 or -2.5.{q.unit ? ` The unit is ${q.unit}.` : ''}</p>
      <input
        id={inputId} type="text" inputMode="decimal" autoComplete="off" value={value}
        onChange={(e) => onChange(e.target.value)} aria-describedby={`${legendId} ${hintId}`}
        className="border-2 border-gray-500 rounded px-3 py-2 w-48"
      />
    </div>
  )
}
