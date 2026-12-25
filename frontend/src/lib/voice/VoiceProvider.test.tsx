import { act, cleanup, render } from '@testing-library/react'
import { useEffect } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { VoiceProvider, usePageCommands, useVoice } from './VoiceProvider'

vi.mock('../auth', () => ({
  useAuth: () => ({
    user: {
      voice_command_language: 'en',
      voice_response_language: 'en',
      class_level: 11,
    },
  }),
}))

class MockRecognition {
  static instances: MockRecognition[] = []
  lang = ''
  continuous = false
  interimResults = false
  maxAlternatives = 0
  onresult: ((event: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string; isFinal?: boolean }>> }) => void) | null = null
  onerror: ((event: { error: string }) => void) | null = null
  onend: (() => void) | null = null
  start = vi.fn()
  stop = vi.fn(() => this.onend?.())
  abort = vi.fn()

  constructor() {
    MockRecognition.instances.push(this)
  }
}

let start: (() => void) | null
let stop: (() => void) | null
let runCommand: ((text: string) => Promise<string>) | null
let commands: string[]
let speechDescriptor: PropertyDescriptor | undefined

function Harness() {
  const voice = useVoice()
  usePageCommands({
    help: () => { commands.push('help'); return 'Help response.' },
    confirm_answer: () => { commands.push('confirm-answer'); return 'Answer confirmed.' },
    correct_answer: (answer) => { commands.push(`correct:${answer}`); return 'Correction heard.' },
    cancel_answer: () => { commands.push('cancel-answer'); return 'Answer discarded.' },
  })
  useEffect(() => {
    start = voice.startListening
    stop = voice.stopListening
    runCommand = voice.run
  }, [voice])
  return null
}

function renderVoice() {
  return render(
    <MemoryRouter>
      <VoiceProvider><Harness /></VoiceProvider>
    </MemoryRouter>,
  )
}

describe('VoiceProvider recognition lifecycle', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    MockRecognition.instances = []
    commands = []
    start = null
    stop = null
    runCommand = null
    speechDescriptor = Object.getOwnPropertyDescriptor(window, 'speechSynthesis')
    Object.defineProperty(window, 'SpeechRecognition', { configurable: true, value: MockRecognition })
  })

  afterEach(() => {
    act(() => stop?.())
    cleanup()
    vi.useRealTimers()
    delete (window as Window & { SpeechRecognition?: unknown }).SpeechRecognition
    if (speechDescriptor) Object.defineProperty(window, 'speechSynthesis', speechDescriptor)
    else Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: undefined })
  })

  it('uses the current final result and ignores duplicate transcripts', async () => {
    renderVoice()
    act(() => start?.())
    const recognition = MockRecognition.instances[0]
    expect(recognition.continuous).toBe(true)
    act(() => recognition.onresult?.({
      resultIndex: 1,
      results: [
        [{ transcript: 'dashboard', isFinal: true }],
        [{ transcript: 'help', isFinal: true }],
      ],
    }))
    expect(commands).toEqual(['help'])
    act(() => recognition.onresult?.({
      resultIndex: 1,
      results: [
        [{ transcript: 'dashboard', isFinal: true }],
        [{ transcript: 'help', isFinal: true }],
      ],
    }))
    expect(commands).toEqual(['help'])
  })

  it('automatically restarts recognition after a normal end', () => {
    renderVoice()
    act(() => start?.())
    act(() => MockRecognition.instances[0].onend?.())
    act(() => vi.advanceTimersByTime(500))
    expect(MockRecognition.instances).toHaveLength(2)
    expect(MockRecognition.instances[1].start).toHaveBeenCalledOnce()
  })

  it('prevents duplicate sessions and cancels a pending restart when stopped', () => {
    renderVoice()
    act(() => {
      start?.()
      start?.()
    })
    expect(MockRecognition.instances).toHaveLength(1)
    act(() => MockRecognition.instances[0].onend?.())
    act(() => stop?.())
    act(() => vi.advanceTimersByTime(10_000))
    expect(MockRecognition.instances).toHaveLength(1)
  })

  it('starts and stops listening with the keyboard shortcut', () => {
    renderVoice()
    const startEvent = new KeyboardEvent('keydown', {
      key: 'v', altKey: true, shiftKey: true, bubbles: true, cancelable: true,
    })
    act(() => window.dispatchEvent(startEvent))
    expect(startEvent.defaultPrevented).toBe(true)
    expect(MockRecognition.instances).toHaveLength(1)

    act(() => window.dispatchEvent(new KeyboardEvent('keydown', {
      key: 'v', altKey: true, shiftKey: true, bubbles: true, cancelable: true,
    })))
    expect(MockRecognition.instances[0].abort).toHaveBeenCalled()
  })

  it('stops retrying after microphone permission is denied', () => {
    renderVoice()
    act(() => start?.())
    act(() => MockRecognition.instances[0].onerror?.({ error: 'not-allowed' }))
    act(() => vi.advanceTimersByTime(10_000))
    expect(MockRecognition.instances).toHaveLength(1)
  })

  it('backs off after repeated no-speech errors and stops after the retry limit', () => {
    renderVoice()
    act(() => start?.())
    const delays = [1_000, 2_000, 4_000, 8_000]
    delays.forEach((delay, index) => {
      act(() => {
        MockRecognition.instances[index].onerror?.({ error: 'no-speech' })
        MockRecognition.instances[index].onend?.()
        vi.advanceTimersByTime(delay - 1)
      })
      expect(MockRecognition.instances).toHaveLength(index + 1)
      act(() => vi.advanceTimersByTime(1))
      expect(MockRecognition.instances).toHaveLength(index + 2)
    })
    act(() => {
      MockRecognition.instances[4].onerror?.({ error: 'no-speech' })
      MockRecognition.instances[4].onend?.()
      vi.advanceTimersByTime(30_000)
    })
    expect(MockRecognition.instances).toHaveLength(5)
  })

  it('pauses, resumes, and interrupts browser speech synthesis', async () => {
    let paused = false
    const synth = {
      speaking: true,
      get paused() { return paused },
      pause: vi.fn(() => { paused = true }),
      resume: vi.fn(() => { paused = false }),
      cancel: vi.fn(),
    }
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: synth })
    renderVoice()
    await act(async () => { await runCommand?.('pause') })
    expect(synth.pause).toHaveBeenCalledOnce()
    await act(async () => { await runCommand?.('resume') })
    expect(synth.resume).toHaveBeenCalledOnce()
    await act(async () => { await runCommand?.('stop') })
    expect(synth.cancel).toHaveBeenCalledOnce()
  })

  it('routes explicit dictated-answer confirmation, correction, and cancellation', async () => {
    renderVoice()
    await act(async () => { await runCommand?.('correct answer is twenty five') })
    await act(async () => { await runCommand?.('confirm answer') })
    await act(async () => { await runCommand?.('cancel answer') })
    expect(commands).toEqual(['correct:twenty five', 'confirm-answer', 'cancel-answer'])
  })
})
