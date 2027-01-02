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

  it('keeps an explicitly started voice session active through prolonged silence by default', () => {
    const s = createSession()
    s.start()
    for (let i = 0; i < 15; i++) {
      last().onend?.()
      vi.advanceTimersByTime(500)
    }
    expect(stops).not.toHaveBeenCalled()
    expect(s.active).toBe(true)
    expect(made).toHaveLength(16)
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

  describe('headphone-mode interrupts while speaking', () => {
    const result = (t: string) => ({ resultIndex: 0, results: [Object.assign([{ transcript: t, isFinal: true }], { isFinal: true })] })

    it('does not listen during speech unless interrupts are enabled', () => {
      const s = createSession({ interrupt: { enabled: () => false, accept: () => true, onInterrupt: vi.fn() } })
      s.start()
      s.hold('speaking', true)
      expect(made).toHaveLength(1)
      expect(made[0].abort).toHaveBeenCalled()
      expect(s.interruptListening).toBe(false)
    })

    it('passes only accepted commands through while held, then stops the interrupt listener', () => {
      const onInterrupt = vi.fn()
      const s = createSession({ interrupt: { enabled: () => true, accept: (t) => t === 'stop', onInterrupt } })
      s.start()
      s.hold('speaking', true)
      expect(made).toHaveLength(2)
      expect(s.interruptListening).toBe(true)
      last().onresult?.(result('the lesson text heard from the speaker'))
      expect(onInterrupt).not.toHaveBeenCalled()
      expect(texts).not.toHaveBeenCalled()
      last().onresult?.(result('stop'))
      expect(onInterrupt).toHaveBeenCalledWith('stop')
      expect(s.interruptListening).toBe(false)
      expect(texts).not.toHaveBeenCalled()
    })

    it('keeps the interrupt listener alive across recognition ends and drops it on release', () => {
      const s = createSession({ interrupt: { enabled: () => true, accept: () => true, onInterrupt: vi.fn() } })
      s.start()
      s.hold('speaking', true)
      const first = last()
      first.onend?.()
      vi.advanceTimersByTime(300)
      expect(made).toHaveLength(3)
      s.release()
      expect(last().abort).toHaveBeenCalled()
      expect(s.interruptListening).toBe(false)
      vi.advanceTimersByTime(500)
      // Normal listening resumes after the release cooldown.
      expect(made).toHaveLength(4)
    })

    it('a processing hold (not speech) never opens the interrupt listener', () => {
      const s = createSession({ interrupt: { enabled: () => true, accept: () => true, onInterrupt: vi.fn() } })
      s.start()
      s.hold('processing')
      expect(made).toHaveLength(1)
    })

    it('drops echoed transcripts matching recently spoken text within cooldown, then accepts real commands', () => {
      const onText = vi.fn()
      const s = createSession({ onText, releaseDelayMs: 450, echoCooldownMs: 1800 })
      s.start()
      s.noteSpoken('Opening Chapter 2 Motion in a Straight Line')
      s.hold('speaking', false)
      // Non-headphone mode must never create an interrupt recognizer.
      expect(made).toHaveLength(1)
      expect(s.interruptListening).toBe(false)

      s.release()
      // Still in 450ms tail guard: mic must NOT restart prematurely.
      vi.advanceTimersByTime(350)
      expect(made).toHaveLength(1)
      vi.advanceTimersByTime(150)
      expect(made).toHaveLength(2)

      // Trailing loudspeaker echo matching what SAARTHI just said is dropped.
      last().onresult?.({ resultIndex: 0, results: [[{ transcript: 'opening chapter 2 motion', isFinal: true }]] })
      expect(onText).not.toHaveBeenCalled()

      // Distinct learner command passes through immediately.
      last().onresult?.({ resultIndex: 0, results: [[{ transcript: 'open topic 1', isFinal: true }]] })
      expect(onText).toHaveBeenCalledWith('open topic 1')

      // After echo cooldown expires, even similar phrasing is accepted again.
      vi.advanceTimersByTime(2000)
      last().onresult?.({ resultIndex: 0, results: [[{ transcript: 'opening chapter 2 motion', isFinal: true }]] })
      expect(onText).toHaveBeenCalledTimes(2)
    })
  })
})
