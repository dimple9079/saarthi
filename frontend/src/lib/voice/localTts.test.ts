import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  clampSpeechRate,
  getLocalVoices,
  getSavedSpeechRate,
  pickLocalVoice,
  saveSpeechRate,
  speakLocalText,
} from './localTts'

describe('localTts offline voice helper', () => {
  beforeEach(() => {
    window.localStorage.clear()
    vi.restoreAllMocks()
  })

  it('clamps and persists speaking speed safely', () => {
    expect(clampSpeechRate(0.2)).toBe(0.75)
    expect(clampSpeechRate(2.5)).toBe(1.5)
    expect(saveSpeechRate(1.25)).toBe(1.25)
    expect(getSavedSpeechRate()).toBe(1.25)
  })

  it('strictly filters to localService=true voices and refuses cloud-only voices', () => {
    const fakeVoices = [
      { name: 'Cloud Voice', lang: 'en-US', localService: false },
      { name: 'Local Hindi', lang: 'hi-IN', localService: true },
    ] as SpeechSynthesisVoice[]

    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: {
        getVoices: () => fakeVoices,
        cancel: vi.fn(),
        speak: vi.fn(),
        pause: vi.fn(),
        resume: vi.fn(),
      },
    })

    expect(getLocalVoices().map((v) => v.name)).toEqual(['Local Hindi'])
    expect(pickLocalVoice('hi')?.name).toBe('Local Hindi')

    // When only cloud voices exist, speakLocalText returns ok: false honestly.
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: {
        getVoices: () => [{ name: 'Cloud Only', lang: 'en-US', localService: false }],
        cancel: vi.fn(),
        speak: vi.fn(),
      },
    })
    const res = speakLocalText('Hello')
    expect(res.ok).toBe(false)
  })
})
