import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { VoiceSession, type Recognition } from './session'

let made: Recognition[]
const stops = vi.fn()
const texts = vi.fn()
const errors = vi.fn()

function createSession(overrides: Partial<ConstructorParameters<typeof VoiceSession>[0]> = {}) {
  return new VoiceSession({
    create: () => {
      const r: Recognition = {
        lang: '',
        continuous: false,
        interimResults: false,
        maxAlternatives: 1,
        onresult: null,
        onerror: null,
        onend: null,
        start: vi.fn(),
        stop: vi.fn(() => { r.onend?.() }),
        abort: vi.fn(),
      }
      made.push(r)
      return r
    },
    lang: () => 'en-IN',
    onText: texts,
    onStop: stops,
    onError: errors,
    ...overrides,
  })
}

const last = () => made[made.length - 1]

describe('VoiceSession', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    made = []
    stops.mockClear()
    texts.mockClear()
    errors.mockClear()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('restarts after a normal recognition end', () => {
    const s = createSession()
    s.start()
    last().onend?.()
    vi.advanceTimersByTime(500)
    expect(made).toHaveLength(2)
    expect(last().start).toHaveBeenCalledOnce()
  })

  it('stops immediately on fatal permission denial without retrying', () => {
    const s = createSession()
    s.start()
    last().onerror?.({ error: 'not-allowed' })
    vi.advanceTimersByTime(60_000)
    expect(stops).toHaveBeenCalledWith('mic_denied')
    expect(made).toHaveLength(1)
  })

  it('holds recognition while speaking and resumes after release delay', () => {
    const s = createSession()
    s.start()
    s.hold()
    expect(s.isHeld).toBe(true)
    expect(made[0].abort).toHaveBeenCalledOnce()
    vi.advanceTimersByTime(60_000)
    expect(made).toHaveLength(1)
    s.release()
    vi.advanceTimersByTime(299)
    expect(made).toHaveLength(1)
    vi.advanceTimersByTime(1)
    expect(made).toHaveLength(2)
  })

  it('ignores transcripts emitted while held', () => {
    const s = createSession()
    s.start()
    s.hold()
    made[0].onresult?.({ resultIndex: 0, results: [[{ transcript: 'submit', isFinal: true }]] })
    expect(texts).not.toHaveBeenCalled()
  })

  it('backs off after repeated network errors and stops after maxRetries', () => {
    const s = createSession({ maxRetries: 3 })
    s.start()
    for (let i = 0; i < 3; i++) {
      last().onerror?.({ error: 'network' })
      last().onend?.()
      vi.advanceTimersByTime(8_000)
    }
    expect(errors).toHaveBeenCalledWith('mic_network')
    expect(stops).toHaveBeenLastCalledWith('mic_network')
  })

  it('stops after repeated silent endings', () => {
    const s = createSession({ maxSilentEnds: 10 })
    s.start()
    for (let i = 0; i < 10; i++) {
      last().onend?.()
      vi.advanceTimersByTime(500)
    }
    expect(stops).toHaveBeenLastCalledWith('silence')
  })

  it('recovers via watchdog if the browser never reports back', () => {
    const s = createSession({ watchdogMs: 20_000, maxRetries: 3 })
    s.start()
    vi.advanceTimersByTime(20_000)
    expect(made[0].abort).toHaveBeenCalledOnce()
    expect(made).toHaveLength(2)
    vi.advanceTimersByTime(20_000)
    expect(made).toHaveLength(3)
    vi.advanceTimersByTime(20_000)
    expect(stops).toHaveBeenLastCalledWith('mic_error')
  })

  it('deduplicates identical final transcripts within 1800ms', () => {
    const s = createSession()
    s.start()
    last().onresult?.({ resultIndex: 0, results: [[{ transcript: 'Help', isFinal: true }]] })
    last().onresult?.({ resultIndex: 0, results: [[{ transcript: 'help', isFinal: true }]] })
    expect(texts).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(1801)
    last().onresult?.({ resultIndex: 0, results: [[{ transcript: 'help', isFinal: true }]] })
    expect(texts).toHaveBeenCalledTimes(2)
  })

  it('keeps the watchdog armed on empty and non-final results', () => {
    const s = createSession({ watchdogMs: 20_000, maxRetries: 3 })
    s.start()
    last().onresult?.({ resultIndex: 0, results: [] })
    last().onresult?.({ resultIndex: 0, results: [[{ transcript: '   ', isFinal: true }]] })
    last().onresult?.({ resultIndex: 0, results: [[{ transcript: 'next', isFinal: false }]] })
    expect(texts).not.toHaveBeenCalled()
    vi.advanceTimersByTime(20_000)
    expect(made[0].abort).toHaveBeenCalledOnce()
    expect(made).toHaveLength(2)
  })

  it('treats repeated no-speech errors as silence instead of a microphone failure', () => {
    const s = createSession({ maxSilentEnds: 3, maxRetries: 2 })
    s.start()
    for (let i = 0; i < 3; i++) {
      last().onerror?.({ error: 'no-speech' })
      last().onend?.()
      vi.advanceTimersByTime(500)
    }
    expect(errors).not.toHaveBeenCalled()
    expect(stops).toHaveBeenLastCalledWith('silence')
  })

  it('cancels a pending restart cleanly if stopped during restart', () => {
    const s = createSession({ restartDelayMs: 500 })
    s.start()
    last().onend?.()
    s.stop('user')
    vi.advanceTimersByTime(10_000)
    expect(made).toHaveLength(1)
    expect(stops).toHaveBeenCalledWith('user')
  })
})
