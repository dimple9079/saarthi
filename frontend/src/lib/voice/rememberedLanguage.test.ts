import { beforeEach, describe, expect, it } from 'vitest'
import { rememberedVoiceLanguages, rememberVoiceLanguages } from './rememberedLanguage'

describe('remembered voice languages', () => {
  beforeEach(() => localStorage.clear())

  it('defaults to English when nothing is stored', () => {
    expect(rememberedVoiceLanguages()).toEqual({ command: 'en', response: 'en' })
  })

  it('returns the last languages used on this device', () => {
    rememberVoiceLanguages({ command: 'hinglish', response: 'hi' })
    expect(rememberedVoiceLanguages()).toEqual({ command: 'hinglish', response: 'hi' })
  })

  it('ignores invalid or corrupted stored values', () => {
    localStorage.setItem('saarthi-voice-languages', JSON.stringify({ command: 'fr', response: 'xx' }))
    expect(rememberedVoiceLanguages()).toEqual({ command: 'en', response: 'en' })
    localStorage.setItem('saarthi-voice-languages', '{broken')
    expect(rememberedVoiceLanguages()).toEqual({ command: 'en', response: 'en' })
  })
})
