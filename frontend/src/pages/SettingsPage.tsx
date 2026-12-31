import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { PageHeading, useAnnounce } from '../lib/a11y'
import { api, ApiError } from '../lib/api'
import { useAuth } from '../lib/auth'
import type { User } from '../lib/types'
import { speechRecognitionAvailable, usePageCommands } from '../lib/voice/VoiceProvider'
import { HEADPHONE_EVENT, getHeadphoneMode, setHeadphoneMode } from '../lib/voice/headphoneMode'
import { reply } from '../lib/voice/replies'
import { say, type VoiceLang } from '../lib/voice/messages'

type Field = 'content_language' | 'explanation_language' | 'voice_command_language' | 'voice_response_language'

const THREE = [
  { v: 'en', label: 'English' },
  { v: 'hi', label: 'Hindi' },
  { v: 'hinglish', label: 'Hinglish (Hindi in English letters)' },
]
const VOICE_LANGUAGES = [...THREE, { v: 'mr', label: 'Marathi' }]
const SETTINGS: { field: Field; label: string; hint: string; options: { v: string; label: string }[] }[] = [
  { field: 'content_language', label: 'Lesson language', hint: 'Language of the approved lessons and questions. Hinglish is not offered, so lesson content and scientific terms stay accurate. If a reviewed Hindi lesson is not available, English is shown.', options: THREE.slice(0, 2) },
  { field: 'explanation_language', label: 'AI Teacher explanation language', hint: 'Language for simplified AI explanations. If an AI answer in Hindi or Hinglish is not reliable, you get the approved lesson passages instead.', options: THREE },
  { field: 'voice_command_language', label: 'Voice command language', hint: 'The language you will speak commands in, such as "agla sawal", "open physics", or "मागील प्रश्न". Marathi recognition depends on browser speech-service support.', options: VOICE_LANGUAGES },
  { field: 'voice_response_language', label: 'Voice response language', hint: 'The language SAARTHI uses to reply to commands. Marathi spoken output also depends on an installed browser/device voice.', options: VOICE_LANGUAGES },
]

export default function SettingsPage() {
  const { user, setUser, logoutAll } = useAuth()
  const voiceLanguage = (user?.voice_response_language ?? 'en') as VoiceLang
  const navigate = useNavigate()
  const announce = useAnnounce()
  const [saving, setSaving] = useState<Field | null>(null)
  const [signingOutAll, setSigningOutAll] = useState(false)
  const [headphones, setHeadphones] = useState(getHeadphoneMode)
  useEffect(() => {
    const sync = () => setHeadphones(getHeadphoneMode())
    window.addEventListener(HEADPHONE_EVENT, sync)
    return () => window.removeEventListener(HEADPHONE_EVENT, sync)
  }, [])

  async function handleLogoutAll() {
    if (signingOutAll) return
    setSigningOutAll(true)
    try {
      await logoutAll()
      announce('Signed out from all devices.')
      navigate('/login', { replace: true, state: null })
    } catch (e) {
      announce(e instanceof ApiError ? e.message : 'Could not sign out of all devices.', 'assertive')
    } finally {
      setSigningOutAll(false)
    }
  }

  usePageCommands({
    set_language: (arg) => {
      if (saving) return reply('setting_busy', voiceLanguage)
      const [field, value] = arg?.split(':') ?? []
      const setting = SETTINGS.find((item) => item.field === field)
      const option = setting?.options.find((item) => item.v === value)
      if (!setting || !option) return reply('setting_unknown', voiceLanguage)
      void change(setting.field, option.v, setting.label, option.label)
      return reply('saving_setting', voiceLanguage, setting.label, option.label)
    },
    help: () => reply('settings_help', voiceLanguage),
  })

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

  if (!user) return null

  return (
    <>
      <PageHeading title="Settings" eyebrow="Language and voice">Settings</PageHeading>
      <p className="mb-8 text-lg text-muted max-w-3xl">Each language setting is separate. For example, you can read lessons in English, get AI explanations in Hinglish, and speak commands in Hindi.</p>
      <form onSubmit={(e) => e.preventDefault()} className="grid gap-4 md:grid-cols-2">
        {SETTINGS.map((s) => (
          <div key={s.field} className="atlas-panel p-5 sm:p-6 min-w-0">
            <label htmlFor={`set-${s.field}`} className="label text-lg">{s.label}</label>
            <p id={`set-${s.field}-hint`} className="hint mb-3">{s.hint}</p>
            <select id={`set-${s.field}`} aria-describedby={`set-${s.field}-hint`} value={user[s.field]} aria-busy={saving === s.field}
              onChange={(e) => change(s.field, e.target.value, s.label, s.options.find((o) => o.v === e.target.value)!.label)}
              className="field">
              {s.options.map((o) => <option key={o.v} value={o.v}>{o.label}</option>)}
            </select>
          </div>
        ))}
      </form>
      <section aria-labelledby="commands-heading" className="mt-12 card-soft p-5 sm:p-7">
        <h2 id="commands-heading" className="h2">Commands</h2>
        <p className="mb-2">Use the Command box at the top of every page, or press Alt+Shift+V / &ldquo;Speak a command&rdquo; to talk naturally. Common actions use fast local rules (working offline and consistently); open-ended natural questions fall back to the controlled AI agent and AI Teacher when configured.</p>
        <ul className="prose-list">
          <li>Open a subject: "open physics", "biology kholo", "गणित खोलो".</li>
          <li>List topics: "list topics" or "topics batao". Open by number: "open topic number two" or "dusra topic kholo". You can also open by name, for example "open motion graphs".</li>
          <li>Natural variations work for common actions: "mujhe physics padhni hai", "Motion in a Straight Line kholo", "agla topic shuru karo", and "pichhla question dobara sunao".</li>
          <li>In practice or assessment: "next question", "agla sawal", "पिछला प्रश्न", "check answer", "repeat", "submit".</li>
          <li>On a topic, say "is concept ko simple Hindi mein samjhao" to ask the AI Teacher about that topic. Say "meri progress batao" from any page to hear your saved progress.</li>
          <li>To answer by voice: say "my answer is" followed by your answer. SAARTHI repeats the candidate; say "confirm answer", "correct answer is" followed by a correction, "mera answer galat ho gaya change karo" to edit it, or "cancel answer". You can also type or edit the answer.</li>
          <li>For settings, use commands such as "set lesson language to Hindi" or "set voice response language to Marathi". These use a deterministic parser, not open-ended natural-language understanding.</li>
          <li>Submitting an assessment by command asks first: answer "yes", "haan" or "हाँ" to submit, or "no", "nahi" or "नहीं" to cancel.</li>
          <li>Speech: "stop" or "bas" stops speaking, "pause" or "ruko" pauses, "resume" or "jari rakho" continues, "repeat" or "dobara" repeats the last reply.</li>
          <li>Anywhere: "dashboard", "wapas jao", "help".</li>
        </ul>
      </section>
      <section aria-labelledby="interrupt-heading" className="mt-6 card-soft p-5 sm:p-7">
        <h2 id="interrupt-heading" className="h2">Interrupting SAARTHI by voice</h2>
        <label className="option mt-2">
          <input type="checkbox" checked={headphones} aria-describedby="headphone-hint"
            onChange={(e) => {
              setHeadphoneMode(e.target.checked)
              announce(say(e.target.checked ? 'headphone_on' : 'headphone_off', voiceLanguage))
            }} />
          <span>Headphone mode: let me say stop, pause, repeat or next section while SAARTHI is speaking</span>
        </label>
        <p id="headphone-hint" className="hint mt-2">
          Use this only with headphones or earphones. With loudspeakers the microphone can hear SAARTHI's own voice. When it is off,
          the microphone is closed while SAARTHI speaks; say pause or stop in the short gap after it finishes, or press Escape at any time.
          This choice is saved on this device only. You can also say "headphone mode on" or "headphone mode off".
        </p>
      </section>
      <section aria-labelledby="voice-privacy-heading" className="mt-6 card-soft p-5 sm:p-7">
        <h2 id="voice-privacy-heading" className="h2">Voice and privacy</h2>
        <ul className="prose-list">
          <li>Speech recognition in this browser: {speechRecognitionAvailable() ? 'available; individual languages depend on the browser speech service' : 'not available. Use the typed Command box; every command also works by typing.'}</li>
          <li>Spoken replies in this browser: {typeof window !== 'undefined' && 'speechSynthesis' in window ? 'available' : 'not available. Replies are announced to your screen reader instead.'}</li>
          <li>"Speak a command" uses your browser's own speech recognition. In Google Chrome and Microsoft Edge, your voice recording is sent to Google or Microsoft to be converted to text. SAARTHI does not record or store audio; it only receives the recognised text, which is processed in your browser and is not saved.</li>
          <li>Typed commands never leave your browser. Spoken replies use the voices installed on your device.</li>
          <li>The microphone is used only while "Stop listening" is shown, after you press "Speak a command" or use Alt+Shift+V. A browser requires a user action to start microphone capture; allow the microphone for this site if permission was refused.</li>
        </ul>
      </section>
      <section aria-labelledby="sessions-heading" className="mt-6 card-soft p-5 sm:p-7">
        <h2 id="sessions-heading" className="h2">Sessions and security</h2>
        <p className="mb-4">You stay signed in across browser restarts while your session is active (up to 30 days, or 7 days idle). Sign out of all devices if you used a shared computer.</p>
        <button type="button" onClick={handleLogoutAll} aria-disabled={signingOutAll} data-busy={signingOutAll} className="btn btn-dark">
          {signingOutAll ? 'Signing out…' : 'Sign out of all devices'}
        </button>
      </section>
      <section aria-labelledby="help-heading" className="mt-6 atlas-panel p-5 sm:p-7">
        <h2 id="help-heading" className="h2">Help and support</h2>
        <p>For immediate guidance, say “help” or type it in the Command box. Say “dashboard”, “go back”, “pause”, or “resume” to move safely through SAARTHI.</p>
      </section>
    </>
  )
}
