import { describe, expect, it } from 'vitest'
import { detectExplicitResponseLanguageRequest, detectUtteranceLanguage } from './languageDetect'
import { parseCommand } from './intents'

describe('multilingual language detection and switching', () => {
  it('detects Hindi, Marathi, Hinglish, and English accurately', () => {
    expect(detectUtteranceLanguage('मुझे यह समझ नहीं आया')).toBe('hi')
    expect(detectUtteranceLanguage('मला मराठीमध्ये समजावून सांगा')).toBe('mr')
    expect(detectUtteranceLanguage('Mala Marathi madhye samjhav')).toBe('mr')
    expect(detectUtteranceLanguage('Mujhe Physics ka last lesson continue karna hai')).toBe('hinglish')
    expect(detectUtteranceLanguage('Kal jahan chhoda tha wahin se continue karo')).toBe('hinglish')
    expect(detectUtteranceLanguage('Aaj ke liye revision plan bana do')).toBe('hinglish')
    expect(detectUtteranceLanguage('Explain this equation step by step', 'en')).toBe('en')
  })

  it('detects explicit response-language switches mid-conversation', () => {
    expect(detectExplicitResponseLanguageRequest('Mala Marathi madhye samjhav')).toBe('mr')
    expect(detectExplicitResponseLanguageRequest('Hindi mein batao')).toBe('hi')
    expect(detectExplicitResponseLanguageRequest('Explain in Hinglish')).toBe('hinglish')
    expect(detectExplicitResponseLanguageRequest('Reply in English')).toBe('en')
    expect(detectExplicitResponseLanguageRequest('Read the next point')).toBeNull()
  })

  it('routes real project-wide multilingual automation commands deterministically', () => {
    expect(parseCommand('Mujhe Physics ka last lesson continue karna hai')).toEqual({ type: 'resume_last_lesson', subject: 'physics' })
    expect(parseCommand('Kal jahan chhoda tha wahin se continue karo')).toEqual({ type: 'resume_last_lesson' })
    expect(parseCommand('Aaj ke liye revision plan bana do')).toEqual({ type: 'adaptive_recommendations' })
    expect(parseCommand('Mere weak topics identify karo')).toEqual({ type: 'adaptive_recommendations' })
  })
})
