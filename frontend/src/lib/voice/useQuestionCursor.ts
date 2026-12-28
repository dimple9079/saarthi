import { useCallback, useRef } from 'react'
import type { VoiceLang } from './messages'
import { reply } from './replies'

/** Tracks which question the student is on and moves focus between questions for commands. */
export function useQuestionCursor(count: number, idPrefix: string, lang: VoiceLang = 'en') {
  const current = useRef(-1)
  const focus = useCallback((i: number) => {
    const el = document.getElementById(`${idPrefix}-item-${i}`)
    if (!el) return false
    current.current = i
    el.focus()
    el.scrollIntoView?.({ block: 'center' })
    return true
  }, [idPrefix])
  const onFocusItem = (i: number) => () => { current.current = i }
  const currentIndex = () => Math.min(Math.max(current.current, 0), count - 1)
  const itemTextAt = (index: number) => document.getElementById(`${idPrefix}-item-${index}`)?.textContent?.replace(/\s+/g, ' ').trim() ?? ''
  const itemText = () => (count > 0 ? itemTextAt(currentIndex()) : '')
  const next = () => {
    if (count === 0) return reply('no_questions', lang)
    if (current.current >= count - 1) return `${reply('last_question', lang)} ${itemText()}`
    focus(Math.max(0, current.current + 1))
    return itemText()
  }
  const previous = () => {
    if (count === 0) return reply('no_questions', lang)
    const first = current.current <= 0
    focus(first ? 0 : current.current - 1)
    return `${first ? `${reply('first_question', lang)} ` : ''}${itemText()}`
  }
  return { current, currentIndex, focus, onFocusItem, next, previous, itemText }
}
