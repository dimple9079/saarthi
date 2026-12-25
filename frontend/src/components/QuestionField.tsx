import { useEffect } from 'react'
import type { Question } from '../lib/types'
import { parseSpokenNumber } from '../lib/voice/spokenNumber'

/** One question as a labeled form control with voice answers targeted by question ID. */
export function QuestionField({
  q, value, onChange, idPrefix, number,
}: { q: Question; value: string; onChange: (v: string) => void; idPrefix: string; number: number }) {
  useEffect(() => {
    const handler = (event: Event) => {
      const item = document.getElementById(`${idPrefix}-item-${number - 1}`)
      const active = document.activeElement
      const detail = (event as CustomEvent<{ option?: string; answer?: string; questionId?: number }>).detail
      if (detail.questionId !== undefined && detail.questionId !== q.id) return
      if (detail.questionId === undefined && item && active && active !== document.body && !item.contains(active)) return
      if (q.qtype === 'mcq' && (detail.option || detail.answer)) {
        const wanted = (detail.option ?? detail.answer ?? '').replace(/^option\s+/i, '').toLowerCase()
        const found = q.options?.find((o) =>
          o.id.toLowerCase() === wanted ||
          o.text.toLowerCase().startsWith(wanted) ||
          o.text.toLowerCase().includes(`option ${wanted}`)
        )
        if (found) onChange(found.id)
      } else if (q.qtype === 'numeric' && detail.answer) {
        const answer = parseSpokenNumber(detail.answer)
        if (answer) onChange(answer)
      } else if (q.qtype === 'short_answer' && detail.answer) {
        onChange(detail.answer.slice(0, 100))
      }
    }
    window.addEventListener('saarthi:voice-answer', handler)
    return () => window.removeEventListener('saarthi:voice-answer', handler)
  }, [q, onChange, idPrefix, number])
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
  if (q.qtype === 'short_answer') {
    return (
      <div className="mb-3">
        <p id={legendId} className="font-bold text-lg mb-3">Question {number}: {q.prompt}</p>
        <label htmlFor={inputId} className="label">Your short answer</label>
        <p id={hintId} className="hint mb-2">Type up to 100 characters, or dictate and review what was heard before confirming. Grading compares your text with reviewed accepted answers; equivalent wording not listed may be marked incorrect.</p>
        <textarea
          id={inputId} autoComplete="off" value={value} maxLength={100} rows={3}
          onChange={(e) => onChange(e.target.value)} aria-describedby={`${legendId} ${hintId}`}
          className="field"
        />
      </div>
    )
  }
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
