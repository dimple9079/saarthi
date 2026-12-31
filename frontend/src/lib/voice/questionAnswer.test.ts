import { describe, expect, it } from 'vitest'
import { normaliseSpokenMathAnswer, resolveVoiceAnswer } from './questionAnswer'
import type { Question } from '../types'

const shortMathQuestion: Question = {
  id: 42,
  order: 1,
  qtype: 'short_answer',
  prompt: 'State the first equation of motion.',
  unit: null,
  options: [],
}

describe('spoken math integration in practice/assessment answers', () => {
  it('converts spoken math phrases into compact notation', () => {
    expect(normaliseSpokenMathAnswer('v equals u plus a times t')).toBe('v = u + a * t')
    expect(normaliseSpokenMathAnswer('x squared plus y cubed')).toBe('x^2 + y^3')
    expect(normaliseSpokenMathAnswer('ten divided by two point five')).toBe('10 / 2.5')
    expect(normaliseSpokenMathAnswer('open bracket two plus three close bracket')).toBe('(2 + 3)')
  })

  it('leaves ordinary prose short answers untouched', () => {
    expect(normaliseSpokenMathAnswer('rate of change of velocity')).toBe('rate of change of velocity')
  })

  it('resolves spoken math through resolveVoiceAnswer for Practice and Assessment', () => {
    const res = resolveVoiceAnswer(shortMathQuestion, 0, 'v equals u plus a times t', false, 'en')
    expect('candidate' in res).toBe(true)
    if ('candidate' in res) {
      expect(res.candidate.value).toBe('v = u + a * t')
      expect(res.candidate.spoken).toBe('v = u + a * t')
    }
  })
})
