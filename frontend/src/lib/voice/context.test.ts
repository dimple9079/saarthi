import { beforeEach, describe, expect, it } from 'vitest'
import {
  clearConversationHistory,
  getConversationHistory,
  MAX_CONVERSATION_TURNS,
  recordConversationTurn,
  sanitizePageContext,
} from './context'

describe('voice conversation context', () => {
  beforeEach(() => clearConversationHistory())

  it('bounds rolling conversation history to the latest 6 turns', () => {
    for (let i = 1; i <= 10; i++) {
      recordConversationTurn('user', `turn ${i}`)
    }
    const history = getConversationHistory()
    expect(history).toHaveLength(MAX_CONVERSATION_TURNS)
    expect(history[0].content).toBe('turn 5')
    expect(history[history.length - 1].content).toBe('turn 10')
  })

  it('ignores empty turns and truncates overly long content', () => {
    recordConversationTurn('user', '   ')
    expect(getConversationHistory()).toHaveLength(0)

    recordConversationTurn('assistant', 'a'.repeat(900))
    expect(getConversationHistory()[0].content).toHaveLength(600)
  })

  it('clears history cleanly', () => {
    recordConversationTurn('user', 'What is velocity?')
    clearConversationHistory()
    expect(getConversationHistory()).toEqual([])
  })

  it('sanitizes page context fields and drops invalid values', () => {
    const clean = sanitizePageContext({
      page: 'lesson',
      subject: 'Physics',
      topic_id: -5,
      section_index: -2,
      question_index: -1,
      question_count: 4,
      assessment_state: 'in_progress',
    })
    expect(clean).toEqual({
      page: 'lesson',
      subject: 'physics',
      question_count: 4,
      assessment_state: 'in_progress',
    })
  })
})
