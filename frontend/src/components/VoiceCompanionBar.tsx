import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useAnnounce } from '../lib/a11y'
import { getHeadphoneMode, HEADPHONE_EVENT } from '../lib/voice/headphoneMode'
import { getSavedSpeechRate, saveSpeechRate } from '../lib/voice/localTts'
import { useVoice } from '../lib/voice/VoiceProvider'

const SPEEDS = [0.75, 1, 1.25, 1.5] as const

export function describeLocation(pathname: string): string {
  if (pathname === '/' || pathname === '/dashboard') return 'Dashboard. Say open physics or snap to stem.'
  if (pathname.startsWith('/snap-to-stem')) return 'Snap-to-STEM. Upload image or go back.'
  if (pathname.startsWith('/stem')) return 'STEM Lab. Choose solver or check my steps.'
  if (pathname.startsWith('/exams')) return 'Mock exams. Start or resume an exam.'
  if (pathname.startsWith('/ask') || pathname.includes('/ask')) return 'AI Teacher. Ask a question or quiz me.'
  if (pathname.startsWith('/settings')) return 'Settings. Change language or headphone mode.'
  if (pathname.startsWith('/review')) return 'Content review workspace.'
  if (pathname.includes('/practice')) return 'Practice. Say option A or check answer.'
  if (pathname.includes('/assessment')) return 'Assessment. Say answer or submit.'
  if (pathname.startsWith('/topics/')) return 'Topic lesson. Say start lesson or practice.'
  if (pathname.startsWith('/chapters/')) return 'Chapter. Say topics or open topic 1.'
  if (pathname.startsWith('/class/')) return 'Subject. Say list chapters.'
  return 'SAARTHI learning workspace. Say help.'
}

export default function VoiceCompanionBar() {
  const { listening, voiceState } = useVoice()
  const location = useLocation()
  const announce = useAnnounce()
  const [rate, setRate] = useState<number>(() => getSavedSpeechRate())
  const [headphone, setHeadphone] = useState<boolean>(() => getHeadphoneMode())

  useEffect(() => {
    const onHp = (e: Event) => setHeadphone(Boolean((e as CustomEvent<{ on?: boolean }>).detail?.on))
    window.addEventListener(HEADPHONE_EVENT, onHp)
    return () => window.removeEventListener(HEADPHONE_EVENT, onHp)
  }, [])

  const whereAmI = () => {
    const msg = describeLocation(location.pathname)
    announce(msg)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey && e.shiftKey && e.key.toLowerCase() === 'w') {
        e.preventDefault()
        whereAmI()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname])

  const stateLabel = headphone
    ? 'Headphone Mode'
    : voiceState === 'speaking'
      ? 'Speaking'
      : listening || voiceState === 'listening'
        ? 'Listening'
        : 'Paused — Alt+Shift+V'

  const sttSupported = typeof window !== 'undefined' && Boolean(
    (window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown }).SpeechRecognition
    || (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition,
  )

  return (
    <div
      role="region"
      aria-label="Live voice companion"
      className="mt-2 flex flex-wrap items-center gap-2 text-xs"
    >
      <span className="badge badge-ok" aria-live="polite">
        {stateLabel}
      </span>
      <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Speech speed">
        {SPEEDS.map((s) => (
          <button
            key={s}
            type="button"
            className={`btn btn-outline !min-h-[1.75rem] !px-2 !py-0.5 text-xs ${Math.abs(rate - s) < 0.01 ? 'font-bold' : ''}`}
            aria-pressed={Math.abs(rate - s) < 0.01}
            onClick={() => {
              const saved = saveSpeechRate(s)
              setRate(saved)
              announce(`Speech speed set to ${saved}x.`)
            }}
          >
            {s === 1 ? '1.0x' : `${s}x`}
          </button>
        ))}
      </div>
      <button
        type="button"
        className="btn btn-outline !min-h-[1.75rem] !px-2.5 !py-0.5 text-xs"
        aria-keyshortcuts="Alt+Shift+W"
        onClick={whereAmI}
      >
        Where am I?
      </button>
      {!sttSupported && (
        <span role="note" className="text-muted">
          Hands-free voice works best in Chrome/Edge. Keyboard shortcuts (Alt+Shift+W, Space, Ctrl+V paste) work in all browsers.
        </span>
      )}
    </div>
  )
}
