/**
 * Deterministic language detection for English, Hindi, Marathi, and Hinglish (Roman code-switching).
 * Used by the unified Voice AI Agent to understand mid-conversation language switches without
 * overriding a student's saved preference unless they explicitly switch or ask in another language.
 */
import type { VoiceLang } from './messages'

const DEVANAGARI_RE = /[\u0900-\u097F]/g

const MARATHI_DEV_MARKERS = [
  'आहे', 'आहेत', 'नाही', 'मला', 'माझी', 'माझे', 'मराठी', 'सांगा', 'करा', 'उघडा',
  'धडा', 'धडे', 'प्रकरण', 'पुढचा', 'मागचा', 'पुन्हा', 'थांबा', 'विराम', 'सराव',
  'चाचणी', 'प्रगती', 'कमकुवत', 'समजावून', 'मध्ये', 'पाहिजे',
]
const MARATHI_ROMAN_MARKERS = [
  'mala', 'majha', 'majhi', 'majhe', 'marathi', 'madhye', 'samjhav', 'samjav',
  'shikayche', 'shikaycha', 'sanga', 'udghad', 'dhada', 'pudhcha', 'magil', 'aahe',
  'pahije', 'nakko',
]
const HINGLISH_MARKERS = [
  'mujhe', 'mera', 'meri', 'mere', 'aaj', 'kal', 'jahan', 'wahin', 'chhoda',
  'karna', 'karo', 'kholo', 'batao', 'samjhao', 'samajh', 'kya', 'kyun', 'kaise',
  'hai', 'hain', 'nahi', 'nahin', 'mat', 'batana', 'padhna', 'padhni', 'abhi',
  'sawal', 'jawab', 'dobara', 'ruko', 'chalo', 'wapas', 'kamzor', 'banao', 'bana',
  'ke', 'ka', 'ki', 'ko', 'mein', 'par', 'se', 'iska', 'isko', 'wala', 'wali',
]

export function detectUtteranceLanguage(text: string, fallback: VoiceLang = 'en'): VoiceLang {
  const trimmed = text.trim()
  if (!trimmed) return fallback
  const lower = trimmed.toLowerCase()
  const words = new Set(lower.replace(/[^\p{L}\p{N}\p{M}\s]/gu, ' ').split(/\s+/).filter(Boolean))

  // Check Devanagari script first (Hindi vs Marathi).
  const devMatches = trimmed.match(DEVANAGARI_RE)
  if (devMatches && devMatches.length >= 2) {
    const mrScore = MARATHI_DEV_MARKERS.filter((m) => trimmed.includes(m)).length
    return mrScore >= 1 ? 'mr' : 'hi'
  }

  // Roman Marathi markers.
  const mrRoman = MARATHI_ROMAN_MARKERS.filter((m) => words.has(m)).length
  if (mrRoman >= 2 || (mrRoman >= 1 && words.has('marathi'))) {
    return 'mr'
  }

  // Roman Hinglish markers.
  const hiRoman = HINGLISH_MARKERS.filter((m) => words.has(m)).length
  if (hiRoman >= 2) {
    return 'hinglish'
  }

  // Explicit English request.
  if (words.has('english') && (words.has('in') || words.has('reply') || words.has('speak'))) {
    return 'en'
  }

  return fallback
}

/** Detect explicit requests to switch reply language mid-conversation (e.g. "Mala Marathi madhye samjhav"). */
export function detectExplicitResponseLanguageRequest(text: string): VoiceLang | null {
  const lower = text.toLowerCase()
  if (/\b(?:marathi\s+(?:madhye|mein|me)|in\s+marathi)\b/u.test(lower) || lower.includes('मराठीमध्ये') || lower.includes('मराठी में')) {
    return 'mr'
  }
  if (/\b(?:hindi\s+(?:mein|me)|in\s+hindi)\b/u.test(lower) || lower.includes('हिंदी में')) {
    return 'hi'
  }
  if (/\b(?:hinglish\s+(?:mein|me)|in\s+hinglish)\b/u.test(lower)) {
    return 'hinglish'
  }
  if (/\b(?:in\s+english|english\s+(?:mein|me|madhye))\b/u.test(lower)) {
    return 'en'
  }
  return null
}
