import { describe, expect, it } from 'vitest'
import { R, reply } from './replies'
import { resolveVoiceAnswer } from './questionAnswer'
import type { Question } from '../types'

const LANGS = ['en', 'hi', 'hinglish'] as const
// Arrays work for every parameter type here: list parameters join them, others stringify them.
const SAMPLE: unknown[] = [[1, 2], [3], [4], true]

describe('spoken replies follow the voice response language', () => {
  it('every reply has a non-empty English, Hindi and Hinglish version', () => {
    for (const [key, entry] of Object.entries(R)) {
      for (const lang of LANGS) {
        const text = (entry[lang] as (...a: unknown[]) => string)(...SAMPLE)
        expect(text.trim(), `${key}.${lang}`).not.toBe('')
      }
    }
  })

  it('Hindi replies are written in Devanagari and differ from English', () => {
    for (const [key, entry] of Object.entries(R)) {
      const hi = (entry.hi as (...a: unknown[]) => string)(...SAMPLE)
      expect(/[\u0900-\u097F]/u.test(hi), `${key}.hi`).toBe(true)
      expect(hi, key).not.toBe((entry.en as (...a: unknown[]) => string)(...SAMPLE))
    }
  })

  it('Marathi uses its own text where provided and English otherwise', () => {
    expect(reply('practice_correct', 'mr')).toBe('बरोबर.')
    expect(reply('practice_complete', 'hi', 2, 3)).toContain('3 में से 2 सही')
    expect(reply('practice_complete', 'en', 2, 3)).toContain('You got 2 of 3 correct')
  })

  it('names unanswered questions in every language before submitting', () => {
    expect(reply('confirm_unanswered', 'en', [2])).toBe('Question 2 is unanswered. Say yes to submit anyway, or no to go back and answer it.')
    expect(reply('confirm_unanswered', 'hi', [2, 4])).toContain('प्रश्न 2, 4')
    expect(reply('confirm_unanswered', 'hinglish', [3])).toContain('Question 3')
  })

  it('spoken-answer errors use the voice language', () => {
    const q = { id: 1, qtype: 'numeric', prompt: 'p', options: null, unit: null } as unknown as Question
    expect(resolveVoiceAnswer(q, 0, 'banana', false, 'hi')).toEqual({ error: reply('number_unclear', 'hi') })
    expect(resolveVoiceAnswer(q, 0, 'option B', true, 'hinglish')).toEqual({ error: reply('answer_not_option', 'hinglish', 1) })
  })
})
