/** Keeps browser speech recognition alive while a voice session is active. Never starts without a user action. */
export interface RecognitionResult {
  transcript: string
  isFinal?: boolean
}

export interface Recognition {
  lang: string
  continuous: boolean
  interimResults: boolean
  maxAlternatives: number
  onresult: ((event: { resultIndex: number; results: ArrayLike<ArrayLike<RecognitionResult>> }) => void) | null
  onerror: ((event: { error: string }) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
  abort: () => void
}

export type StopReason = 'user' | 'mic_denied' | 'mic_missing' | 'mic_network' | 'mic_error' | 'silence'

export type VoiceState =
  | 'idle'
  | 'starting'
  | 'listening'
  | 'processing'
  | 'speaking'
  | 'paused'
  | 'recovering'
  | 'stopped'
  | 'permission_denied'
  | 'mic_unavailable'
  | 'unsupported'
  | 'recoverable_error'
  | 'fatal_error'

const FATAL_ERRORS: Record<string, StopReason> = {
  'not-allowed': 'mic_denied',
  'service-not-allowed': 'mic_denied',
  'audio-capture': 'mic_missing',
  'language-not-supported': 'mic_error',
  'bad-grammar': 'mic_error',
}

const STOP_TO_STATE: Record<StopReason, VoiceState> = {
  user: 'stopped',
  silence: 'stopped',
  mic_denied: 'permission_denied',
  mic_missing: 'mic_unavailable',
  mic_network: 'recoverable_error',
  mic_error: 'fatal_error',
}

export interface VoiceSessionOptions {
  create: () => Recognition
  lang: () => string
  onText: (transcript: string) => void
  onStop: (reason: StopReason) => void
  onError?: (reason: StopReason) => void
  onStateChange?: (state: VoiceState) => void
  dedupeKey?: (transcript: string) => string
  maxRetries?: number
  maxSilentEnds?: number
  watchdogMs?: number
  silenceStopMs?: number
  releaseDelayMs?: number
  restartDelayMs?: number
  echoCooldownMs?: number
  /**
   * Opt-in barge-in ("headphone mode"). While held for speech, recognition keeps running and a transcript is
   * passed to onInterrupt only when accept() says it is an allowed interrupt command. Off unless enabled()
   * returns true, because with loudspeakers the microphone can hear SAARTHI's own voice.
   */
  interrupt?: { enabled: () => boolean; accept: (transcript: string) => boolean; onInterrupt: (transcript: string) => void }
}

export class VoiceSession {
  active = false
  state: VoiceState = 'idle'
  private rec: Recognition | null = null
  private held = false // true while the app is speaking or executing a command, so it does not hear itself
  private silent = 0
  private failures = 0
  private generation = 0
  private timer: ReturnType<typeof setTimeout> | undefined
  private silenceTimer: ReturnType<typeof setTimeout> | undefined
  private lastTranscript: { key: string; at: number } | null = null
  private lastSpoken: { text: string; tokens: Set<string>; at: number } | null = null
  private interruptRec: Recognition | null = null
  private interruptTimer: ReturnType<typeof setTimeout> | undefined
  private readonly o: VoiceSessionOptions

  constructor(options: VoiceSessionOptions) {
    this.o = options
  }

  get isHeld(): boolean {
    return this.held
  }

  private setState(next: VoiceState) {
    if (this.state === next) return
    this.state = next
    this.o.onStateChange?.(next)
  }

  setSpeaking() {
    if (this.active) this.setState('speaking')
  }

  setProcessing() {
    if (this.active) this.setState('processing')
  }

  /** Record text SAARTHI is speaking so loudspeaker echo picked up after TTS ends can be dropped safely. */
  noteSpoken(text: string) {
    const normalized = text.toLocaleLowerCase().replace(/[^\p{L}\p{N}\s]+/gu, ' ').replace(/\s+/g, ' ').trim()
    if (!normalized) return
    const tokens = new Set(normalized.split(' ').filter((w) => w.length >= 2))
    this.lastSpoken = { text: normalized, tokens, at: Date.now() }
  }

  private isEcho(transcript: string, now: number): boolean {
    if (!this.lastSpoken) return false
    const cooldown = this.o.echoCooldownMs ?? 1800
    if (now - this.lastSpoken.at > cooldown) return false
    const norm = transcript.toLocaleLowerCase().replace(/[^\p{L}\p{N}\s]+/gu, ' ').replace(/\s+/g, ' ').trim()
    if (!norm) return false
    // Require >= 22 chars for substring match (or 4+ tokens with >= 80% overlap) so short commands
    // suggested inside SAARTHI prompts ("next question", "open chapter 2", "check answer") are never dropped.
    if (norm.length >= 22 && this.lastSpoken.text.includes(norm)) return true
    if (this.lastSpoken.text.length >= 22 && norm.includes(this.lastSpoken.text)) return true
    const heardTokens = norm.split(' ').filter((w) => w.length >= 2)
    if (heardTokens.length >= 4 && this.lastSpoken.tokens.size > 0) {
      let overlap = 0
      for (const tok of heardTokens) {
        if (this.lastSpoken.tokens.has(tok)) overlap += 1
      }
      if (overlap / heardTokens.length >= 0.8) return true
    }
    return false
  }

  start() {
    if (this.active) return
    this.active = true
    this.held = false
    this.silent = 0
    this.failures = 0
    this.lastTranscript = null
    this.lastSpoken = null
    this.setState('starting')
    this.listen()
  }

  stop(reason: StopReason = 'user') {
    if (!this.active) return
    this.active = false
    this.held = false
    this.lastSpoken = null
    this.generation += 1
    this.drop()
    this.dropInterrupt()
    this.setState(STOP_TO_STATE[reason])
    this.o.onStop(reason)
  }

  /** Pause recognition (e.g. while SAARTHI is speaking or processing a command) to prevent mic echo. */
  hold(nextState: VoiceState = 'paused', interruptible = false) {
    if (!this.active) return
    this.held = true
    this.generation += 1
    this.drop()
    this.setState(nextState)
    if (interruptible && this.o.interrupt?.enabled()) this.listenForInterrupt(this.generation)
    else this.dropInterrupt()
  }

  /** True while an interrupt-only recogniser is running during speech (headphone mode). */
  get interruptListening(): boolean {
    return this.interruptRec !== null
  }

  private dropInterrupt() {
    if (this.interruptTimer !== undefined) { clearTimeout(this.interruptTimer); this.interruptTimer = undefined }
    const current = this.interruptRec
    this.interruptRec = null
    try { current?.abort() } catch { /* already ended */ }
  }

  private listenForInterrupt(gen: number, tries = 0) {
    this.dropInterrupt()
    if (!this.active || !this.held || this.generation !== gen) return
    let r: Recognition
    try { r = this.o.create() } catch { return }
    r.lang = this.o.lang()
    r.continuous = true
    r.interimResults = false
    r.maxAlternatives = 1
    this.interruptRec = r
    r.onresult = (event) => {
      if (this.interruptRec !== r || this.generation !== gen || !this.held) return
      if (!event.results?.length) return
      const index = Math.min(Math.max(event.resultIndex ?? 0, 0), event.results.length - 1)
      const result = event.results[index]?.[0]
      const transcript = result?.transcript?.trim()
      if (!transcript || result?.isFinal === false) return
      if (!this.o.interrupt?.accept(transcript)) return
      this.dropInterrupt()
      this.lastTranscript = { key: this.o.dedupeKey ? this.o.dedupeKey(transcript.toLocaleLowerCase()) : transcript.toLocaleLowerCase(), at: Date.now() }
      this.o.interrupt.onInterrupt(transcript)
    }
    r.onerror = (event) => {
      if (this.interruptRec !== r) return
      const fatal = FATAL_ERRORS[event.error]
      if (fatal) { this.dropInterrupt(); this.stop(fatal) }
    }
    r.onend = () => {
      if (this.interruptRec !== r) return
      this.interruptRec = null
      // Chrome ends continuous recognition after silence; keep the interrupt listener alive while speaking.
      if (this.active && this.held && this.generation === gen && tries < 50) {
        this.interruptTimer = setTimeout(() => this.listenForInterrupt(gen, tries + 1), 250)
      }
    }
    try { r.start() } catch { this.interruptRec = null }
  }

  /** Resume recognition after TTS or command handling completes, with a brief cooldown to avoid trailing echo. */
  release() {
    if (!this.active || !this.held) return
    this.dropInterrupt()
    if (this.lastSpoken) this.lastSpoken.at = Date.now()
    this.held = false
    this.setState('recovering')
    this.later(this.o.releaseDelayMs ?? 300)
  }

  private clearTimers() {
    if (this.timer !== undefined) {
      clearTimeout(this.timer)
      this.timer = undefined
    }
    if (this.silenceTimer !== undefined) {
      clearTimeout(this.silenceTimer)
      this.silenceTimer = undefined
    }
  }

  private drop() {
    this.clearTimers()
    const current = this.rec
    this.rec = null
    try {
      current?.abort()
    } catch {
      /* Recognition may already have ended. */
    }
  }

  private later(ms: number) {
    if (this.timer !== undefined) clearTimeout(this.timer)
    this.timer = setTimeout(() => {
      this.timer = undefined
      this.listen()
    }, ms)
  }

  private listen() {
    if (!this.active || this.held || this.rec) return
    let r: Recognition
    try {
      r = this.o.create()
    } catch {
      this.stop('mic_error')
      return
    }
    const gen = ++this.generation
    this.rec = r
    r.lang = this.o.lang()
    r.continuous = true
    r.interimResults = false
    r.maxAlternatives = 1

    const maxRetries = this.o.maxRetries ?? 5
    // A voice session is explicitly started by the learner; silence alone must not end it.
    // Keep the old bounded behaviour available for callers that opt in via maxSilentEnds.
    const maxSilentEnds = this.o.maxSilentEnds ?? Number.POSITIVE_INFINITY
    const watchdogMs = this.o.watchdogMs ?? 20_000
    const silenceStopMs = this.o.silenceStopMs ?? 10_000
    let heard = false
    let failed = false
    let lastError: string | null = null

    r.onresult = (event) => {
      if (this.generation !== gen || this.rec !== r || !this.active || this.held) return
      if (!event.results || event.results.length === 0) return
      const index = Math.min(Math.max(event.resultIndex ?? 0, 0), event.results.length - 1)
      const result = event.results[index]?.[0]
      const transcript = result?.transcript?.trim()
      // Empty or non-final results must NOT disarm the watchdog or reset failure/silence counters.
      if (!transcript || result?.isFinal === false) return
      const normalized = transcript.toLocaleLowerCase().replace(/\s+/g, ' ')
      const key = this.o.dedupeKey ? this.o.dedupeKey(normalized) : normalized
      const now = Date.now()
      if (this.isEcho(transcript, now)) return
      if (this.lastTranscript && this.lastTranscript.key === key && now - this.lastTranscript.at <= 1800) {
        return
      }
      if (this.silenceTimer !== undefined) {
        clearTimeout(this.silenceTimer)
        this.silenceTimer = undefined
      }
      if (this.timer !== undefined) {
        clearTimeout(this.timer)
        this.timer = undefined
      }
      this.failures = 0
      this.silent = 0
      heard = true
      this.lastTranscript = { key, at: now }
      this.o.onText(transcript)
      // If onText did not hold the session (e.g. fire-and-forget handler), cycle after silence.
      if (this.generation === gen && this.active && !this.held && this.rec === r) {
        this.silenceTimer = setTimeout(() => {
          if (this.generation === gen && this.active && !this.held && this.rec === r) {
            try {
              r.stop()
            } catch {
              /* Already stopped. */
            }
          }
        }, silenceStopMs)
      }
    }

    r.onerror = (event) => {
      if (this.generation !== gen || this.rec !== r || !this.active) return
      const fatal = FATAL_ERRORS[event.error]
      if (fatal) {
        this.stop(fatal)
        return
      }
      if (event.error === 'aborted' || event.error === 'no-speech') return
      failed = true
      lastError = event.error
      if (this.failures === 0) {
        this.setState('recoverable_error')
        this.o.onError?.(event.error === 'network' ? 'mic_network' : 'mic_error')
      }
      this.failures += 1
    }

    r.onend = () => {
      if (this.generation !== gen || this.rec !== r) return
      this.rec = null
      this.clearTimers()
      if (!this.active || this.held) return
      if (failed) {
        if (this.failures >= maxRetries) {
          this.stop(lastError === 'network' ? 'mic_network' : 'mic_error')
          return
        }
        this.setState('recovering')
        const delay = Math.min(500 * 2 ** this.failures, 8_000)
        this.later(delay)
        return
      }
      if (!heard && ++this.silent >= maxSilentEnds) {
        this.stop('silence')
        return
      }
      this.setState('recovering')
      this.later(this.o.restartDelayMs ?? 500)
    }

    try {
      r.start()
      if (this.generation === gen && this.active && !this.held) {
        this.setState('listening')
      }
    } catch (error) {
      if (typeof DOMException !== 'undefined' && error instanceof DOMException && error.name === 'InvalidStateError') {
        r.onend?.()
        return
      }
      this.rec = null
      this.stop('mic_error')
      return
    }

    // Recover if the browser speech engine hangs without firing onend or onresult.
    this.timer = setTimeout(() => {
      if (this.generation !== gen || this.rec !== r || !this.active || this.held) return
      this.drop()
      this.failures += 1
      if (this.failures >= maxRetries) this.stop('mic_error')
      else {
        this.setState('recovering')
        this.listen()
      }
    }, watchdogMs)
  }
}
