import { useState } from 'react'
import { PageHeading, useAnnounce } from '../lib/a11y'
import { api, ApiError } from '../lib/api'
import { useAuth } from '../lib/auth'
import type { User } from '../lib/types'

type Field = 'content_language' | 'explanation_language' | 'voice_command_language' | 'voice_response_language'

const THREE = [
  { v: 'en', label: 'English' },
  { v: 'hi', label: 'Hindi' },
  { v: 'hinglish', label: 'Hinglish (Hindi in English letters)' },
]
const SETTINGS: { field: Field; label: string; hint: string; options: { v: string; label: string }[] }[] = [
  { field: 'content_language', label: 'Lesson language', hint: 'Language of the approved lessons and questions. Hinglish is not offered, so lesson content and scientific terms stay accurate. If a reviewed Hindi lesson is not available, English is shown.', options: THREE.slice(0, 2) },
  { field: 'explanation_language', label: 'AI Teacher explanation language', hint: 'Language for simplified AI explanations. If an AI answer in Hindi or Hinglish is not reliable, you get the approved lesson passages instead.', options: THREE },
  { field: 'voice_command_language', label: 'Voice command language', hint: 'The language you will speak commands in, such as "agla sawal" or "open physics".', options: THREE },
  { field: 'voice_response_language', label: 'Voice response language', hint: 'The language SAARTHI uses to reply to commands.', options: THREE },
]

function speechRecognitionSupported() {
  if (typeof window === 'undefined') return false
  const w = window as unknown as Record<string, unknown>
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition)
}

export default function SettingsPage() {
  const { user, setUser } = useAuth()
  const announce = useAnnounce()
  const [saving, setSaving] = useState<Field | null>(null)
  if (!user) return null

  async function change(field: Field, value: string, label: string, optionLabel: string) {
    if (saving) return
    setSaving(field)
    try {
      setUser(await api.patch<User>('/api/auth/me', { [field]: value }))
      announce(`${label} set to ${optionLabel}. Saved.`)
    } catch (e) {
      announce(e instanceof ApiError ? e.message : 'Could not save the setting.', 'assertive')
    } finally {
      setSaving(null)
    }
  }

  return (
    <>
      <PageHeading title="Settings">Settings</PageHeading>
      <p className="mb-4">Each language setting is separate. For example, you can read lessons in English, get AI explanations in Hinglish, and speak commands in Hindi.</p>
      <form onSubmit={(e) => e.preventDefault()} className="space-y-6">
        {SETTINGS.map((s) => (
          <div key={s.field} className="border-2 border-gray-300 rounded bg-white p-4">
            <label htmlFor={`set-${s.field}`} className="block font-semibold text-lg">{s.label}</label>
            <p id={`set-${s.field}-hint`} className="text-muted mb-2">{s.hint}</p>
            <select id={`set-${s.field}`} aria-describedby={`set-${s.field}-hint`} value={user[s.field]} aria-busy={saving === s.field}
              onChange={(e) => change(s.field, e.target.value, s.label, s.options.find((o) => o.v === e.target.value)!.label)}
              className="border-2 border-gray-500 rounded p-2">
              {s.options.map((o) => <option key={o.v} value={o.v}>{o.label}</option>)}
            </select>
          </div>
        ))}
      </form>
      <section aria-labelledby="commands-heading" className="mt-8">
        <h2 id="commands-heading" className="text-2xl font-bold mb-2">Commands</h2>
        <p className="mb-2">Use the Command box at the top of every page. Type a command, or use "Speak a command" if your browser supports speech recognition. Commands are understood by fixed rules, not by AI, so they work offline and give the same result every time.</p>
        <ul className="list-disc pl-6">
          <li>Open a subject: "open physics", "biology kholo", "गणित खोलो".</li>
          <li>Open a topic: "open acceleration", "dihybrid cross kholo".</li>
          <li>On a topic: "start practice", "test shuru karo", "teacher se poocho", "next topic".</li>
          <li>In practice or assessment: "next question", "agla sawal", "पिछला प्रश्न", "check answer", "repeat", "submit".</li>
          <li>Submitting an assessment by command asks first: answer "yes", "haan" or "हाँ" to submit, or "no", "nahi" or "नहीं" to cancel.</li>
          <li>Speech: "stop" or "bas" stops speaking, "pause" or "ruko" pauses, "resume" or "jari rakho" continues, "repeat" or "dobara" repeats the last reply.</li>
          <li>Anywhere: "dashboard", "wapas jao", "help".</li>
        </ul>
      </section>
      <section aria-labelledby="voice-privacy-heading" className="mt-8">
        <h2 id="voice-privacy-heading" className="text-2xl font-bold mb-2">Voice and privacy</h2>
        <ul className="list-disc pl-6">
          <li>Speech recognition in this browser: {speechRecognitionSupported() ? 'available' : 'not available. Use the typed Command box; every command also works by typing.'}</li>
          <li>Spoken replies in this browser: {typeof window !== 'undefined' && 'speechSynthesis' in window ? 'available' : 'not available. Replies are announced to your screen reader instead.'}</li>
          <li>"Speak a command" uses your browser's own speech recognition. In Google Chrome and Microsoft Edge, your voice recording is sent to Google or Microsoft to be converted to text. SAARTHI does not record or store audio; it only receives the recognised text, which is processed in your browser and is not saved.</li>
          <li>Typed commands never leave your browser. Spoken replies use the voices installed on your device.</li>
          <li>The microphone is used only while "Stop listening" is shown, after you press "Speak a command". If permission was refused, allow the microphone for this site in your browser settings.</li>
        </ul>
      </section>
    </>
  )
}
