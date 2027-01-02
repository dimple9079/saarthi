/**
 * Offline-safe local Text-to-Speech helper.
 *
 * Security & honesty invariants:
 * - Only treats voices with localService === true as offline-capable.
 * - Never assumes SpeechSynthesis works offline without checking available local voices.
 * - Always exposes a clear failure reason so UI falls back to screen-reader text.
 */

const RATE_KEY = 'saarthi:tts:rate'
let activeGeneration = 0

export function clampSpeechRate(rate: number): number {
  if (!Number.isFinite(rate)) return 1
  return Math.max(0.75, Math.min(1.5, Math.round(rate * 100) / 100))
}

export function getSavedSpeechRate(): number {
  try {
    const raw = window.localStorage.getItem(RATE_KEY)
    return raw ? clampSpeechRate(Number(raw)) : 1
  } catch {
    return 1
  }
}

export function saveSpeechRate(rate: number): number {
  const safe = clampSpeechRate(rate)
  try {
    window.localStorage.setItem(RATE_KEY, String(safe))
  } catch {
    // Ignore storage quota issues safely.
  }
  return safe
}

export function getLocalVoices(): SpeechSynthesisVoice[] {
  const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined
  if (!synth || typeof synth.getVoices !== 'function') return []
  return synth.getVoices().filter((v) => v.localService === true)
}

export function pickLocalVoice(langPrefix = 'en'): SpeechSynthesisVoice | null {
  const locals = getLocalVoices()
  if (!locals.length) return null
  const target = langPrefix.toLowerCase()
  const pref = target.split('-')[0]
  return (
    locals.find((v) => v.lang.toLowerCase() === target)
    ?? locals.find((v) => v.lang.toLowerCase().startsWith(pref))
    ?? locals.find((v) => v.lang.toLowerCase() === 'en-in')
    ?? locals[0]
  )
}

export function speakLocalText(
  text: string,
  options?: { rate?: number; lang?: string; onEnd?: () => void },
): { ok: true; voiceName: string; usedFallbackVoice?: boolean; missingLocale?: string } | { ok: false; reason: string } {
  const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined
  if (!synth || typeof SpeechSynthesisUtterance === 'undefined') {
    options?.onEnd?.()
    return { ok: false, reason: 'Browser speech synthesis is unavailable. Use your screen reader to read the lesson.' }
  }
  const requestedLang = (options?.lang ?? 'en').toLowerCase()
  const requestedPrefix = requestedLang.split('-')[0]
  const voice = pickLocalVoice(requestedLang)
  if (!voice) {
    options?.onEnd?.()
    return { ok: false, reason: 'No local offline voice is installed in this browser. Use your screen reader to read the lesson.' }
  }
  const matchedRequested = voice.lang.toLowerCase().startsWith(requestedPrefix)
  try {
    const gen = ++activeGeneration
    synth.cancel()
    const u = new SpeechSynthesisUtterance(text)
    u.voice = voice
    u.lang = voice.lang
    u.rate = clampSpeechRate(options?.rate ?? getSavedSpeechRate())
    if (options?.onEnd) {
      let finished = false
      const done = () => {
        if (finished || gen !== activeGeneration) return
        finished = true
        options.onEnd?.()
      }
      u.onend = done
      u.onerror = done
    }
    synth.speak(u)
    return matchedRequested
      ? { ok: true, voiceName: voice.name, usedFallbackVoice: false }
      : { ok: true, voiceName: voice.name, usedFallbackVoice: true, missingLocale: options?.lang ?? requestedLang }
  } catch {
    options?.onEnd?.()
    return { ok: false, reason: 'Could not start local speech synthesis. Use your screen reader instead.' }
  }
}

export function pauseLocalTts(): void {
  try { window.speechSynthesis?.pause() } catch { /* ignore */ }
}

export function resumeLocalTts(): void {
  try { window.speechSynthesis?.resume() } catch { /* ignore */ }
}

export function stopLocalTts(): void {
  activeGeneration += 1
  try { window.speechSynthesis?.cancel() } catch { /* ignore */ }
}
