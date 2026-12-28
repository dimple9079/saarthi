import { speechRecognitionAvailable, useVoice } from '../lib/voice/VoiceProvider'
import { Mic } from './Icons'

export default function VoiceAccessPanel({ registration = false }: { registration?: boolean }) {
  const { listening, voiceError, startListening, stopListening } = useVoice()
  const supported = speechRecognitionAvailable()

  return (
    <section className="card-soft p-4" aria-labelledby="voice-access-heading">
      <h2 id="voice-access-heading" className="eyebrow mb-2">Voice guidance</h2>
      <p id="voice-access-hint" className="hint mb-3">
        {supported
          ? registration
            ? 'Say “help”, “focus name”, “focus email”, “focus password”, “focus class”, or “create account”, then answer yes to confirm. Press Alt+Shift+V or use the button to start or stop listening. Your browser will ask before using the microphone and may send audio to its speech service. Never speak your password; enter it with your screen reader, keyboard, or password manager.'
            : 'Say “help”, “focus email”, “focus password”, or “sign in”, then answer yes to confirm. Press Alt+Shift+V or use the button to start or stop listening. Your browser will ask before using the microphone and may send audio to its speech service. Never speak your password; enter it with your screen reader, keyboard, or password manager.'
          : 'Speech recognition is unavailable in this browser. Use the labeled form fields with your screen reader, keyboard, or password manager. Never speak your password.'}
      </p>
      {supported && (
        <button
          type="button"
          className={`btn btn-outline btn-sm ${listening ? 'listening' : ''}`}
          aria-pressed={listening}
          aria-keyshortcuts="Alt+Shift+V"
          aria-describedby="voice-access-hint"
          onClick={listening ? stopListening : startListening}
        >
          <Mic />
          {listening ? 'Stop listening' : 'Speak for guidance'}
        </button>
      )}
      {voiceError && !listening && <p role="alert" className="notice notice-bad mt-3 text-sm">{voiceError}</p>}
    </section>
  )
}
