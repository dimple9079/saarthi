import { useCallback, useRef } from 'react'

/** Tracks which question the student is on and moves focus between questions for commands. */
export function useQuestionCursor(count: number, idPrefix: string) {
  const current = useRef(0)
  const focus = useCallback((i: number) => {
    const el = document.getElementById(`${idPrefix}-item-${i}`)
    if (!el) return false
    current.current = i
    el.focus()
    el.scrollIntoView?.({ block: 'center' })
    return true
  }, [idPrefix])
  const onFocusItem = (i: number) => () => { current.current = i }
  const next = () => (current.current + 1 < count ? (focus(current.current + 1), `Question ${current.current + 1} of ${count}.`) : 'This is the last question.')
  const previous = () => (current.current > 0 ? (focus(current.current - 1), `Question ${current.current + 1} of ${count}.`) : 'This is the first question.')
  const itemText = () => document.getElementById(`${idPrefix}-item-${current.current}`)?.innerText.replace(/\s+/g, ' ').trim() ?? ''
  return { current, focus, onFocusItem, next, previous, itemText }
}
