import { useEffect, useRef, useState } from 'react'
import { speechRecognitionAvailable, useVoice } from '../lib/voice/VoiceProvider'
import type { VoiceState } from '../lib/voice/session'
import { Mic } from './Icons'

const VOICE_STATUS_LABEL: Partial<Record<VoiceState, string>> = {
  starting: 'Starting microphone…',
  listening: 'Listening',
  processing: 'Processing command…',
  speaking: 'Speaking… (press Escape to interrupt)',
  paused: 'Voice paused',
  recovering: 'Reconnecting microphone…',
  permission_denied: 'Microphone permission denied',
  mic_unavailable: 'Microphone unavailable',
  unsupported: 'Voice input not supported in this browser',
  recoverable_error: 'Temporary microphone error — retrying',
  fatal_error: 'Voice input stopped due to an error',
}

/** Typed or spoken commands. Both go through the same rule-based parser; no AI model is used. */
export default function CommandBar() {
  const { run, listening, voiceState, voiceError, startListening, stopListening } = useVoice()
  const [text, setText] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  // When the microphone cannot be used, move focus to the typed command box: the accessible fallback.
  useEffect(() => {
    if (voiceState === 'permission_denied' || voiceState === 'mic_unavailable' || voiceState === 'unsupported') inputRef.current?.focus()
  }, [voiceState, voiceError])
  const recognitionSupported = speechRecognitionAvailable()
  const statusLabel = VOICE_STATUS_LABEL[voiceState]

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!text.trim()) return
    const t = text
    setText('')
    await run(t)
  }

  function listen() {
    if (listening) stopListening()
    else startListening()
  }

  return (
    <form onSubmit={submit} role="search" aria-label="Commands"
      className="atlas-command !rounded-[1.75rem] flex flex-wrap items-center gap-2 px-3 py-2 sm:px-4">
      <label htmlFor="command-input" className="eyebrow shrink-0 pl-1">Command</label>
      <input ref={inputRef} id="command-input" value={text} onChange={(e) => setText(e.target.value)} autoComplete="off"
        aria-describedby="command-hint" placeholder="open physics · next question · help"
        className="field !min-h-[2.6rem] !rounded-full flex-1 min-w-[12rem]" />
      <span id="command-hint" className="sr-only">Type a command such as open physics, start practice, next question, or help. Hindi and Hinglish also work. Submitting an assessment asks you to confirm with yes.</span>
      {recognitionSupported && <span id="command-voice-hint" className="sr-only">Press Alt plus Shift plus V to start or stop voice commands from the keyboard, or use the Speak a command button. Browser speech recognition may send audio to the browser provider. Never speak a password.</span>}
      <button type="submit" className="btn btn-outline btn-sm">Run</button>
      {recognitionSupported && (
        <button type="button" onClick={listen} aria-describedby="command-voice-hint" aria-keyshortcuts="Alt+Shift+V" aria-pressed={listening} className={`btn btn-primary btn-sm ${listening ? 'listening' : ''}`}>
          <Mic />
          {listening ? 'Stop listening' : 'Speak a command'}
        </button>
      )}
      {voiceError && !listening && (
        <p role="alert" className="notice notice-bad w-full text-sm !py-2">{voiceError}</p>
      )}
      {statusLabel && (
        <span role="status" aria-live="polite" className="text-xs font-medium text-muted px-2 w-full sm:w-auto">
          {statusLabel}
        </span>
      )}
    </form>
  )
}
