import { useRef, useState } from 'react'
import { useAuth } from '../lib/auth'
import { useAnnounce } from '../lib/a11y'
import { useVoice } from '../lib/voice/VoiceProvider'
import { say, SPEECH_LANG, type VoiceLang } from '../lib/voice/messages'

// Minimal typing for the (prefixed) Web Speech API, which is not in the TS DOM lib.
interface Recognition {
  lang: string; interimResults: boolean; maxAlternatives: number
  onresult: ((e: { results: { 0: { transcript: string } }[] }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  start: () => void; stop: () => void
}
type RecognitionCtor = new () => Recognition
const getRecognition = (): RecognitionCtor | undefined =>
  (window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor }).SpeechRecognition ??
  (window as unknown as { webkitSpeechRecognition?: RecognitionCtor }).webkitSpeechRecognition

/** Typed or spoken commands. Both go through the same rule-based parser; no AI model is used. */
export default function CommandBar() {
  const { user } = useAuth()
  const { run } = useVoice()
  const announce = useAnnounce()
  const [text, setText] = useState('')
  const [listening, setListening] = useState(false)
  const recRef = useRef<Recognition | null>(null)
  const Rec = typeof window !== 'undefined' ? getRecognition() : undefined
  const cmdLang = (user?.voice_command_language ?? 'en') as VoiceLang
  const respLang = (user?.voice_response_language ?? 'en') as VoiceLang

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!text.trim()) return
    const t = text
    setText('')
    await run(t)
  }

  function listen() {
    if (!Rec) { announce(say('no_mic', respLang)); return }
    if (listening) { recRef.current?.stop(); return }
    const r = new Rec()
    r.lang = SPEECH_LANG[cmdLang]
    r.interimResults = false
    r.maxAlternatives = 1
    r.onresult = (e) => { window.clearTimeout(timer); void run(e.results[0][0].transcript, true) }
    r.onerror = (e) => {
      const key = e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'mic_denied'
        : e.error === 'audio-capture' ? 'mic_missing'
        : e.error === 'network' ? 'mic_network'
        : e.error === 'aborted' ? null : 'mic_error'
      if (key) announce(say(key, respLang), 'assertive')
    }
    // Some browsers never report back when no speech service or microphone responds; stop after 10 s.
    const timer = window.setTimeout(() => { try { r.stop() } catch { /* already stopped */ } setListening(false); announce(say('mic_error', respLang), 'assertive') }, 10_000)
    r.onend = () => { window.clearTimeout(timer); setListening(false) }
    recRef.current = r
    window.speechSynthesis?.cancel() // do not let the app's own speech be heard as a command
    setListening(true)
    announce(say('listening', respLang))
    try {
      r.start()
    } catch {
      setListening(false)
      announce(say('mic_error', respLang), 'assertive')
    }
  }

  return (
    <form onSubmit={submit} role="search" aria-label="Commands" className="flex flex-wrap items-end gap-2">
      <div>
        <label htmlFor="command-input" className="block text-sm text-white">Command</label>
        <input id="command-input" value={text} onChange={(e) => setText(e.target.value)} autoComplete="off"
          aria-describedby="command-hint" className="rounded px-2 py-1 bg-white text-ink border-2 border-white w-56" />
        <span id="command-hint" className="sr-only">Type a command such as open physics, start practice, next question, or help. Hindi and Hinglish also work. Submitting an assessment asks you to confirm with yes.</span>
      </div>
      <button type="submit" className="bg-white text-brand font-semibold px-3 py-1 rounded border-2 border-white">Run</button>
      {Rec && (
        <button type="button" onClick={listen} aria-pressed={listening} className="bg-white text-brand font-semibold px-3 py-1 rounded border-2 border-white">
          {listening ? 'Stop listening' : 'Speak a command'}
        </button>
      )}
    </form>
  )
}
