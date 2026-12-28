import type { VoiceLang } from './messages'

/**
 * The last voice languages a student used on this device, so the sign-in and registration pages (before anyone is
 * signed in) can listen and reply in the same language. Only the language codes are stored, never account data.
 */
const KEY = 'saarthi-voice-languages'
const VALID: VoiceLang[] = ['en', 'hi', 'hinglish', 'mr']

export interface VoiceLanguages { command: VoiceLang; response: VoiceLang }

export function rememberedVoiceLanguages(): VoiceLanguages {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<VoiceLanguages> | null
    return {
      command: raw && VALID.includes(raw.command as VoiceLang) ? raw.command as VoiceLang : 'en',
      response: raw && VALID.includes(raw.response as VoiceLang) ? raw.response as VoiceLang : 'en',
    }
  } catch {
    return { command: 'en', response: 'en' }
  }
}

export function rememberVoiceLanguages(languages: VoiceLanguages) {
  try {
    localStorage.setItem(KEY, JSON.stringify(languages))
  } catch {
    // Storage unavailable (private mode, preview frame): signed-out pages fall back to English.
  }
}
