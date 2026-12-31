import { describe, expect, it } from 'vitest'
import { parseCommand } from './intents'

describe('voice-first interactive quiz intents', () => {
  it('parses start, hint, stop, check, and next quiz controls', () => {
    expect(parseCommand('start an interactive quiz on this topic').type).toBe('start_quiz')
    expect(parseCommand('quiz me on this topic').type).toBe('start_quiz')
    expect(parseCommand('ask me a question').type).toBe('start_quiz')
    expect(parseCommand('give me a hint').type).toBe('quiz_hint')
    expect(parseCommand('stop the interactive session').type).toBe('stop_quiz')
    expect(parseCommand('exit quiz').type).toBe('stop_quiz')
    expect(parseCommand('check my answer').type).toBe('check_answer')
    expect(parseCommand('next question').type).toBe('next_question')
  })

  it('captures spoken answers and corrections without auto-submitting', () => {
    expect(parseCommand('option B')).toEqual({ type: 'select_option', option: 'B' })
    expect(parseCommand('my answer is 5')).toEqual({ type: 'dictate_answer', answer: '5' })
    expect(parseCommand('change my answer to 10')).toEqual({ type: 'correct_answer', answer: '10' })
  })
})
