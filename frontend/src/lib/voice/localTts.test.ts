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

  it('falls back cleanly to en-IN / default local voice for missing mr-IN/hi-IN and always resolves onEnd', () => {
    const onEndNoVoice = vi.fn()
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: {
        getVoices: () => [{ name: 'Cloud Only', lang: 'en-US', localService: false }],
        cancel: vi.fn(),
        speak: vi.fn(),
      },
    })
    expect(speakLocalText('नमस्कार', { lang: 'mr-IN', onEnd: onEndNoVoice }).ok).toBe(false)
    expect(onEndNoVoice).toHaveBeenCalledOnce()

    const prevUtterance = globalThis.SpeechSynthesisUtterance
    class FakeUtterance {
      text: string
      lang = ''
      rate = 1
      voice: SpeechSynthesisVoice | null = null
      onend: (() => void) | null = null
      onerror: (() => void) | null = null
      constructor(t: string) { this.text = t }
    }
    Object.defineProperty(globalThis, 'SpeechSynthesisUtterance', { configurable: true, value: FakeUtterance })
    const speakMock = vi.fn((u: FakeUtterance) => u.onend?.())
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: {
        getVoices: () => [
          { name: 'Local US', lang: 'en-US', localService: true },
          { name: 'Local India', lang: 'en-IN', localService: true },
        ] as SpeechSynthesisVoice[],
        cancel: vi.fn(),
        speak: speakMock,
      },
    })
    try {
      const onEndFallback = vi.fn()
      const res = speakLocalText('नमस्कार', { lang: 'mr-IN', onEnd: onEndFallback })
      expect(res).toMatchObject({ ok: true, voiceName: 'Local India', usedFallbackVoice: true, missingLocale: 'mr-IN' })
      expect(onEndFallback).toHaveBeenCalledOnce()
    } finally {
      Object.defineProperty(globalThis, 'SpeechSynthesisUtterance', { configurable: true, value: prevUtterance })
    }
  })
})
