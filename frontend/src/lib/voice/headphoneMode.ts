/**
 * Device preference: "headphone mode" lets the student interrupt SAARTHI by voice while it is speaking.
 * Stored per device (it depends on whether this computer uses headphones), off by default.
 */
const KEY = 'saarthi-headphone-mode'
export const HEADPHONE_EVENT = 'saarthi:headphone-mode'

export function getHeadphoneMode(): boolean {
  try { return localStorage.getItem(KEY) === '1' } catch { return false }
}

export function setHeadphoneMode(on: boolean) {
  try { if (on) localStorage.setItem(KEY, '1'); else localStorage.removeItem(KEY) } catch { /* storage unavailable */ }
  window.dispatchEvent(new CustomEvent(HEADPHONE_EVENT, { detail: { on } }))
}

/** Commands allowed to interrupt speech: short and about controlling speech, so stray speech is ignored. */
export const INTERRUPT_INTENTS = new Set(['stop_speaking', 'pause_speaking', 'stop_listening', 'next_section', 'previous_section', 'repeat'])
