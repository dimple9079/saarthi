import { act, cleanup, render } from '@testing-library/react'
import { useEffect } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { SPEECH_EVENT, VoiceProvider, cancelSpeech, formatProgressReply, hasPausedSpeech, pauseSpeech, pickSubjectClass, resumeSpeech, speak, usePageCommands, useVoice } from './VoiceProvider'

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
let tellFn: ((text: string, forceSpeak?: boolean) => boolean) | null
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
    tellFn = voice.tell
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

  it('backs off after repeated network errors and stops after the retry limit', () => {
    renderVoice()
    act(() => start?.())
    const delays = [1_000, 2_000, 4_000, 8_000]
    delays.forEach((delay, index) => {
      act(() => {
        MockRecognition.instances[index].onerror?.({ error: 'network' })
        MockRecognition.instances[index].onend?.()
        vi.advanceTimersByTime(delay - 1)
      })
      expect(MockRecognition.instances).toHaveLength(index + 1)
      act(() => vi.advanceTimersByTime(1))
      expect(MockRecognition.instances).toHaveLength(index + 2)
    })
    act(() => {
      MockRecognition.instances[4].onerror?.({ error: 'network' })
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

  it('treats yes and no as confirming or discarding a dictated answer when nothing else is pending', async () => {
    renderVoice()
    let reply = ''
    await act(async () => { reply = await runCommand!('haan') })
    expect(reply).toBe('Answer confirmed.')
    await act(async () => { reply = await runCommand!('nahi') })
    expect(reply).toBe('Answer discarded.')
    expect(commands).toEqual(['confirm-answer', 'cancel-answer'])
  })

  it('holds the mic during tell() and releases on utterance completion', () => {
    const utterances: { onend?: (() => void) | null; text: string }[] = []
    class FakeUtterance {
      lang = ''
      text: string
      onend: (() => void) | null = null
      onerror: (() => void) | null = null
      constructor(t: string) { this.text = t }
    }
    const prevUtterance = (globalThis as { SpeechSynthesisUtterance?: unknown }).SpeechSynthesisUtterance
    Object.defineProperty(globalThis, 'SpeechSynthesisUtterance', { configurable: true, value: FakeUtterance })
    const synth = {
      speaking: false,
      paused: false,
      cancel: vi.fn(() => { synth.speaking = false }),
      speak: vi.fn((u: FakeUtterance) => { synth.speaking = true; utterances.push(u) }),
    }
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: synth })
    try {
      renderVoice()
      act(() => start?.())
      expect(MockRecognition.instances).toHaveLength(1)
      act(() => { expect(tellFn?.('Answer is correct.')).toBe(true) })
      expect(MockRecognition.instances[0].abort).toHaveBeenCalledOnce()
      act(() => { vi.advanceTimersByTime(5_000) })
      expect(MockRecognition.instances).toHaveLength(1)
      act(() => { synth.speaking = false; utterances.at(-1)?.onend?.(); vi.advanceTimersByTime(300) })
      expect(MockRecognition.instances).toHaveLength(2)
    } finally {
      Object.defineProperty(globalThis, 'SpeechSynthesisUtterance', { configurable: true, value: prevUtterance })
    }
  })

  it('interrupts speech on Escape and resumes listening', () => {
    const cancel = vi.fn()
    class FakeUtterance {
      lang = ''
      text: string
      onend: (() => void) | null = null
      onerror: (() => void) | null = null
      constructor(t: string) { this.text = t }
    }
    const prevUtterance = (globalThis as { SpeechSynthesisUtterance?: unknown }).SpeechSynthesisUtterance
    Object.defineProperty(globalThis, 'SpeechSynthesisUtterance', { configurable: true, value: FakeUtterance })
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: { speaking: true, paused: false, cancel, speak: vi.fn() },
    })
    try {
      renderVoice()
      act(() => start?.())
      act(() => { tellFn?.('A very long lesson explanation.') })
      expect(MockRecognition.instances).toHaveLength(1)
      act(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })))
      expect(cancel).toHaveBeenCalled()
      act(() => vi.advanceTimersByTime(300))
      expect(MockRecognition.instances).toHaveLength(2)
    } finally {
      Object.defineProperty(globalThis, 'SpeechSynthesisUtterance', { configurable: true, value: prevUtterance })
    }
  })

  it('chunks long speech synthesis text into smaller utterances', () => {
    const spoken: string[] = []
    class FakeUtterance {
      lang = ''
      text: string
      onend: (() => void) | null = null
      onerror: (() => void) | null = null
      constructor(t: string) { this.text = t }
    }
    const prevUtterance = (globalThis as { SpeechSynthesisUtterance?: unknown }).SpeechSynthesisUtterance
    Object.defineProperty(globalThis, 'SpeechSynthesisUtterance', { configurable: true, value: FakeUtterance })
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: { speaking: false, paused: false, cancel: vi.fn(), speak: vi.fn((u: FakeUtterance) => spoken.push(u.text)) },
    })
    try {
      const done = vi.fn()
      const longText = 'word '.repeat(90).trim()
      expect(speak(longText, 'en', done)).toBe(true)
      expect(spoken.length).toBeGreaterThan(1)
      expect(spoken.every((chunk) => chunk.length <= 181)).toBe(true)
    } finally {
      Object.defineProperty(globalThis, 'SpeechSynthesisUtterance', { configurable: true, value: prevUtterance })
    }
  })

  it('reads main content for read_page and stops session on stop_listening', async () => {
    const main = document.createElement('main')
    main.innerText = 'Physics Chapter 1\n/\nMotion in a Straight Line'
    document.body.appendChild(main)
    try {
      renderVoice()
      act(() => start?.())
      let reply = ''
      await act(async () => { reply = (await runCommand?.('read page')) ?? '' })
      expect(reply).toContain('Physics Chapter 1')
      expect(reply).not.toContain('\n/\n')
      await act(async () => { await runCommand?.('stop listening') })
      expect(MockRecognition.instances[0].abort).toHaveBeenCalled()
    } finally {
      main.remove()
    }
  })

  it('prevents a cancelled older utterance from releasing the mic during a newer utterance', () => {
    const utterances: { onend?: (() => void) | null; text: string }[] = []
    class FakeUtterance {
      lang = ''
      text: string
      onend: (() => void) | null = null
      onerror: (() => void) | null = null
      constructor(t: string) { this.text = t }
    }
    const prevUtterance = (globalThis as { SpeechSynthesisUtterance?: unknown }).SpeechSynthesisUtterance
    Object.defineProperty(globalThis, 'SpeechSynthesisUtterance', { configurable: true, value: FakeUtterance })
    const synth = {
      speaking: false,
      paused: false,
      cancel: vi.fn(),
      speak: vi.fn((u: FakeUtterance) => { synth.speaking = true; utterances.push(u) }),
    }
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: synth })
    try {
      renderVoice()
      act(() => start?.())
      act(() => { tellFn?.('First utterance.') })
      const firstEnd = utterances[0].onend
      act(() => { tellFn?.('Second utterance.') })
      const secondEnd = utterances[1].onend
      // Stale completion from cancelled first utterance must NOT release the microphone.
      act(() => { firstEnd?.(); vi.advanceTimersByTime(1_000) })
      expect(MockRecognition.instances).toHaveLength(1)
      // Completion of the active second utterance MUST release the microphone.
      act(() => { synth.speaking = false; secondEnd?.(); vi.advanceTimersByTime(300) })
      expect(MockRecognition.instances).toHaveLength(2)
    } finally {
      Object.defineProperty(globalThis, 'SpeechSynthesisUtterance', { configurable: true, value: prevUtterance })
    }
  })

  it('navigates visible headings and produces a structured page overview', async () => {
    const main = document.createElement('main')
    const h1 = document.createElement('h1')
    h1.textContent = 'Motion in a Straight Line'
    const h2 = document.createElement('h2')
    h2.textContent = 'Acceleration'
    const hidden = document.createElement('h2')
    hidden.textContent = 'Decorative Heading'
    hidden.setAttribute('aria-hidden', 'true')
    main.append(h1, h2, hidden)
    document.body.appendChild(main)
    try {
      renderVoice()
      let overview = ''
      await act(async () => { overview = (await runCommand?.('read page')) ?? '' })
      expect(overview).toContain('Motion in a Straight Line')
      expect(overview).toContain('Acceleration')
      expect(overview).not.toContain('Decorative Heading')
      let heading = ''
      await act(async () => { heading = (await runCommand?.('next heading')) ?? '' })
      expect(heading).toBe('Motion in a Straight Line')
      await act(async () => { heading = (await runCommand?.('next heading')) ?? '' })
      expect(heading).toBe('Acceleration')
    } finally {
      main.remove()
    }
  })

  it('pauses at the chunk being spoken and resumes from that chunk, then runs the completion callback', () => {
    const spoken: string[] = []
    class FakeUtterance {
      lang = ''
      text: string
      onstart: (() => void) | null = null
      onend: (() => void) | null = null
      onerror: (() => void) | null = null
      constructor(t: string) { this.text = t }
    }
    const queue: FakeUtterance[] = []
    const prevUtterance = (globalThis as { SpeechSynthesisUtterance?: unknown }).SpeechSynthesisUtterance
    Object.defineProperty(globalThis, 'SpeechSynthesisUtterance', { configurable: true, value: FakeUtterance })
    const synth = {
      speaking: false, paused: false,
      cancel: vi.fn(() => { queue.length = 0; synth.speaking = false }),
      speak: vi.fn((u: FakeUtterance) => { synth.speaking = true; queue.push(u); spoken.push(u.text) }),
    }
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: synth })
    const events: string[] = []
    const onEvent = (e: Event) => events.push((e as CustomEvent<{ state: string }>).detail.state)
    window.addEventListener(SPEECH_EVENT, onEvent)
    try {
      const done = vi.fn()
      const text = Array.from({ length: 4 }, (_, i) => `Sentence ${i} ${'word '.repeat(40)}`).join(' ')
      expect(speak(text, 'en', done)).toBe(true)
      const parts = spoken.length
      expect(parts).toBeGreaterThan(1)
      act(() => { queue[0].onstart?.(); queue[0].onend?.(); queue[1].onstart?.() })
      expect(pauseSpeech()).toBe(true)
      expect(hasPausedSpeech()).toBe(true)
      expect(done).not.toHaveBeenCalled()
      spoken.length = 0
      expect(resumeSpeech()).toBe(true)
      // Resumes at the second chunk, not from the beginning.
      expect(spoken).toHaveLength(parts - 1)
      expect(hasPausedSpeech()).toBe(false)
      act(() => { queue.at(-1)?.onend?.() })
      expect(done).toHaveBeenCalledOnce()
      expect(events).toEqual(['paused', 'resumed'])
      expect(pauseSpeech()).toBe(false)
      speak('Short', 'en')
      act(() => { pauseSpeech() })
      cancelSpeech()
      expect(hasPausedSpeech()).toBe(false)
      expect(resumeSpeech()).toBe(false)
    } finally {
      window.removeEventListener(SPEECH_EVENT, onEvent)
      Object.defineProperty(globalThis, 'SpeechSynthesisUtterance', { configurable: true, value: prevUtterance })
    }
  })

  it('returns false from speak() when speechSynthesis throws so callers fall back to announce()', () => {
    const prevUtterance = globalThis.SpeechSynthesisUtterance
    class MockUtterance {
      text: string
      lang = ''
      constructor(text: string) { this.text = text }
    }
    Object.defineProperty(globalThis, 'SpeechSynthesisUtterance', { configurable: true, value: MockUtterance })
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: { cancel: vi.fn(), speak: vi.fn(() => { throw new Error('TTS unavailable') }), speaking: false, paused: false },
    })
    try {
      renderVoice()
      let spoke = true
      act(() => { spoke = tellFn?.('Feedback message', true) ?? true })
      expect(spoke).toBe(false)
    } finally {
      Object.defineProperty(globalThis, 'SpeechSynthesisUtterance', { configurable: true, value: prevUtterance })
    }
  })
})

describe('pickSubjectClass', () => {
  const topics = [
    { subject_slug: 'physics', class_level: 11 },
    { subject_slug: 'biology', class_level: 12 },
    { subject_slug: 'chemistry', class_level: 12 },
  ]
  it('opens the class with approved topics when the student class has none', () => {
    expect(pickSubjectClass('physics', 12, topics)).toBe(11)
    expect(pickSubjectClass('biology', 11, topics)).toBe(12)
  })
  it("keeps the student's own class when it has approved topics or nothing is known", () => {
    expect(pickSubjectClass('chemistry', 12, topics)).toBe(12)
    expect(pickSubjectClass('english', 12, topics)).toBe(12)
    expect(pickSubjectClass('physics', 12, null)).toBe(12)
    expect(pickSubjectClass('physics', null, null)).toBe(11)
  })
})

describe('VoiceProvider agent fallback and natural conversation', () => {
  const originalFetch = globalThis.fetch

  beforeEach(() => {
    commands = []
    start = null
    stop = null
    runCommand = null
    globalThis.fetch = vi.fn()
  })

  afterEach(() => {
    cleanup()
    globalThis.fetch = originalFetch
  })

  it('never calls the agent for deterministic commands', async () => {
    renderVoice()
    let replyText = ''
    await act(async () => { replyText = (await runCommand?.('help')) ?? '' })
    expect(replyText).toBe('Help response.')
    expect(globalThis.fetch).not.toHaveBeenCalled()
  })

  it('gives page-specific dictate_question handler priority over the agent', async () => {
    function AskHarness() {
      const voice = useVoice()
      usePageCommands({
        dictate_question: (q) => {
          commands.push(`dictate:${q}`)
          return 'Question captured.'
        },
      })
      useEffect(() => { runCommand = voice.run }, [voice])
      return null
    }
    render(<MemoryRouter><VoiceProvider><AskHarness /></VoiceProvider></MemoryRouter>)
    let replyText = ''
    await act(async () => { replyText = (await runCommand?.('Why does acceleration change velocity?')) ?? '' })
    expect(replyText).toBe('Question captured.')
    expect(commands).toEqual(['dictate:Why does acceleration change velocity?'])
    expect(globalThis.fetch).not.toHaveBeenCalled()
  })

  it('falls back to the context-aware agent for unresolved natural-language utterances', async () => {
    const fetchMock = vi.mocked(globalThis.fetch).mockResolvedValue(
      new Response(JSON.stringify({
        action: 'open_topic',
        topic_id: 7,
        topic_title: 'Acceleration',
        subject: 'physics',
        class_level: 11,
        question: null,
        reply: 'Acceleration khol rahe hain.',
      }), { status: 200, headers: { 'Content-Type': 'application/json' } }),
    )
    renderVoice()
    let replyText = ''
    await act(async () => { replyText = (await runCommand?.('mujhe ye samajh nahi aaya')) ?? '' })
    expect(fetchMock).toHaveBeenCalledOnce()
    const [url, init] = fetchMock.mock.calls[0]
    expect(String(url)).toBe('/api/agent/command')
    const body = JSON.parse(String(init?.body))
    expect(body.text).toBe('mujhe ye samajh nahi aaya')
    expect(body.response_language).toBe('hinglish')
    expect(body).toHaveProperty('context')
    expect(body).toHaveProperty('history')
    expect(replyText).toBe('Acceleration khol rahe hain.')
  })

  it('degrades gracefully to not_understood when the agent fails', async () => {
    vi.mocked(globalThis.fetch).mockRejectedValue(new Error('network down'))
    renderVoice()
    let replyText = ''
    await act(async () => { replyText = (await runCommand?.('blorb zzz unclear')) ?? '' })
    expect(replyText).toMatch(/not sure what you meant/i)
  })

  it('pauses and prompts the student for their doubt on pause_and_ask', async () => {
    renderVoice()
    let replyText = ''
    await act(async () => { replyText = (await runCommand?.('Ruko, mera ek doubt hai.')) ?? '' })
    expect(replyText).toContain('Pause kiya.')
    expect(replyText).toContain('Apna doubt boliye.')
    expect(globalThis.fetch).not.toHaveBeenCalled()
  })

  it('formats real progress with scores, weak areas, and resume recommendation', () => {
    const text = formatProgressReply({
      topics_completed: 2,
      topics_started: 4,
      available_topics: 6,
      assessments: [
        { topic_id: 1, topic_title: 'Acceleration', chapter_title: 'Motion', best_score: 4, total: 5, passed: true, attempts: 1, last_submitted_at: '2026-12-29T10:00:00Z' },
        { topic_id: 2, topic_title: 'Projectile Motion', chapter_title: 'Motion in a Plane', best_score: 1, total: 5, passed: false, attempts: 2, last_submitted_at: '2026-12-30T10:00:00Z' },
      ],
      recent: [
        { topic_id: 3, topic_title: 'Matrices', chapter_id: 1, chapter_title: 'Matrices', subject_name: 'Mathematics', class_level: 12, lesson_status: 'started', last_opened_at: '2026-12-30T11:00:00Z' },
      ],
    }, 'en')
    expect(text).toContain('2 of 6 available topics')
    expect(text).toContain('Assessments taken: 2, passed: 1')
    expect(text).toContain('4/5 (Acceleration)')
    expect(text).toContain('Topics needing review: Projectile Motion.')
    expect(text).toContain('Recommended next: resume Matrices.')
  })

  it('Escape cancels active speech and releases session cleanly without duplicate recognizers', () => {
    vi.useFakeTimers()
    const created: { start: ReturnType<typeof vi.fn>; abort: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn> }[] = []
    class FakeRec {
      lang = ''; continuous = false; interimResults = false; maxAlternatives = 1
      onresult = null; onerror = null; onend = null
      start = vi.fn(); abort = vi.fn(); stop = vi.fn()
      constructor() { created.push(this) }
    }
    const prevRec = (window as unknown as Record<string, unknown>).SpeechRecognition
    const prevUtterance = globalThis.SpeechSynthesisUtterance
    class FakeUtterance {
      text: string; lang = ''; onstart = null; onend = null; onerror = null
      constructor(t: string) { this.text = t }
    }
    const cancelMock = vi.fn()
    Object.defineProperty(window, 'SpeechRecognition', { configurable: true, value: FakeRec })
    Object.defineProperty(globalThis, 'SpeechSynthesisUtterance', { configurable: true, value: FakeUtterance })
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: { cancel: cancelMock, speak: vi.fn(), getVoices: () => [], speaking: true, paused: false },
    })
    try {
      renderVoice()
      act(() => {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'V', altKey: true, shiftKey: true, bubbles: true }))
      })
      expect(created).toHaveLength(1)
      act(() => {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
      })
      expect(cancelMock).toHaveBeenCalled()
      act(() => { vi.advanceTimersByTime(600) })
      // Not held during Escape -> must NOT spawn a duplicate recognizer.
      expect(created).toHaveLength(1)
    } finally {
      Object.defineProperty(window, 'SpeechRecognition', { configurable: true, value: prevRec })
      Object.defineProperty(globalThis, 'SpeechSynthesisUtterance', { configurable: true, value: prevUtterance })
      vi.useRealTimers()
    }
  })
})
