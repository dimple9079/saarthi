import { api } from '../api'
import type { Question } from '../types'
import type { VoiceLang } from './messages'
import { parseSpokenNumber } from './spokenNumber'
import { reply } from './replies'

export interface VoiceAnswerCandidate {
  questionId: number
  questionNumber: number
  qtype: Question['qtype']
  value: string
  spoken: string
}

const MATH_WORD_DIGITS: Readonly<Record<string, string>> = {
  zero: '0', one: '1', two: '2', three: '3', four: '4',
  five: '5', six: '6', seven: '7', eight: '8', nine: '9',
  ten: '10', eleven: '11', twelve: '12', thirteen: '13',
  fourteen: '14', fifteen: '15', sixteen: '16', seventeen: '17',
  eighteen: '18', nineteen: '19', twenty: '20',
}

const SPOKEN_MATH_CUE = /\b(?:equals|is equal to|plus|minus|times|multiplied by|divided by|divide by|squared|cubed|to the power of|power of|open bracket|close bracket)\b/i

/**
 * Lightweight synchronous conversion of spoken math phrases into compact notation for short-answer
 * practice/assessment fields. Leaves ordinary prose answers untouched.
 */
export function normaliseSpokenMathAnswer(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed || !SPOKEN_MATH_CUE.test(trimmed)) return trimmed
  let value = trimmed
    .replace(/\bopen bracket\b|\bopen parenthesis\b/gi, '(')
    .replace(/\bclose bracket\b|\bclose parenthesis\b/gi, ')')
    .replace(/\bdivided by\b|\bdivide by\b/gi, '/')
    .replace(/\bmultiplied by\b|\btimes\b|\binto\b/gi, '*')
    .replace(/\bto the power of\b|\bpower of\b/gi, '^')
    .replace(/\bis equal to\b|\bequals\b/gi, '=')
    .replace(/\bplus\b/gi, '+')
    .replace(/\bminus\b/gi, '-')
    .replace(/\bsquared\b/gi, '^2')
    .replace(/\bcubed\b/gi, '^3')
  for (const [word, digit] of Object.entries(MATH_WORD_DIGITS)) {
    value = value.replace(new RegExp(`\\b${word}\\b`, 'gi'), digit)
  }
  value = value
    .replace(/\b(\d+)\s+point\s+(\d+)\b/gi, '$1.$2')
    .replace(/\s+/g, ' ')
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')')
    .replace(/\s+\^/g, '^')
    .trim()
  return value
}

export interface ParsedSpokenMath {
  notation: string
  spoken: string
  mathml: string
  confirmation_required: boolean
}

/**
 * Calls the safe backend AST parser (`POST /api/agent/parse-math`) for authoritative spoken-math
 * notation, spoken confirmation text, and XML-escaped MathML.
 */
export async function parseSpokenMathRemote(text: string): Promise<ParsedSpokenMath> {
  return api.post<ParsedSpokenMath>('/api/agent/parse-math', { text: text.trim().slice(0, 240) })
}

export function resolveVoiceAnswer(
  question: Question,
  index: number,
  value: string,
  optionOnly: boolean,
  lang: VoiceLang = 'en',
): { candidate: VoiceAnswerCandidate } | { error: string } {
  const questionNumber = index + 1
  if (optionOnly && question.qtype !== 'mcq') {
    return { error: reply('answer_not_option', lang, questionNumber) }
  }
  if (question.qtype === 'mcq') {
    const wanted = value.toLowerCase().replace(/^option\s+/, '').trim()
    const byId = question.options?.find((option) => option.id.toLowerCase() === wanted)
    const matches = question.options?.filter((option) => option.text.toLowerCase().startsWith(wanted)) ?? []
    const selected = byId ?? (matches.length === 1 ? matches[0] : undefined)
    if (!selected) {
      return { error: matches.length > 1
        ? reply('option_ambiguous', lang, questionNumber)
        : reply('option_unmatched', lang, questionNumber) }
    }
    return {
      candidate: {
        questionId: question.id, questionNumber, qtype: question.qtype, value: selected.id,
        spoken: `${lang === 'hi' || lang === 'mr' ? OPT_WORD[lang] : 'option'} ${selected.id}: ${selected.text}`,
      },
    }
  }
  if (optionOnly) return { error: reply('answer_not_option', lang, questionNumber) }
  if (question.qtype === 'numeric') {
    const number = parseSpokenNumber(value)
    if (number === null) return { error: reply('number_unclear', lang) }
    return {
      candidate: { questionId: question.id, questionNumber, qtype: question.qtype, value: number, spoken: number },
    }
  }
  const answer = normaliseSpokenMathAnswer(value)
  if (!answer) return { error: reply('answer_empty', lang, questionNumber) }
  if (answer.length > 100) return { error: reply('answer_too_long', lang) }
  return {
    candidate: { questionId: question.id, questionNumber, qtype: question.qtype, value: answer, spoken: answer },
  }
}

export function dispatchVoiceAnswer(candidate: VoiceAnswerCandidate) {
  window.dispatchEvent(new CustomEvent('saarthi:voice-answer', {
    detail: candidate.qtype === 'mcq'
      ? { option: candidate.value, questionId: candidate.questionId }
      : { answer: candidate.value, questionId: candidate.questionId },
  }))
}

const Q_WORD: Record<VoiceLang, string> = {
  en: 'Question',
  hi: 'प्रश्न',
  hinglish: 'Question',
  mr: 'प्रश्न',
}

const OPT_WORD: Record<VoiceLang, string> = {
  en: 'Option',
  hi: 'विकल्प',
  hinglish: 'Option',
  mr: 'पर्याय',
}

/** Build spoken options list only, in the selected voice language. */
export function spokenOptionsText(question: Question, number: number, lang: VoiceLang = 'en'): string {
  if (question.qtype !== 'mcq' || !question.options?.length) {
    return {
      en: `Question ${number} has no multiple-choice options. Say my answer is, followed by your answer.`,
      hi: `प्रश्न ${number} में विकल्प नहीं हैं। मेरा जवाब है के बाद अपना उत्तर बोलें।`,
      hinglish: `Question ${number} mein options nahi hain. My answer is ke baad apna jawab boliye.`,
      mr: `प्रश्न ${number} मध्ये पर्याय नाहीत. माझे उत्तर आहे नंतर तुमचे उत्तर सांगा.`,
    }[lang]
  }
  return question.options
    .map((o, i) => `${OPT_WORD[lang]} ${o.id?.toUpperCase() || 'ABCD'[i] || i + 1}: ${o.text}.`)
    .join(' ')
}

/** Build a clear spoken prompt with all MCQ options or numeric/short-answer hint in the selected voice language. */
export function spokenQuestionText(question: Question, number: number, lang: VoiceLang = 'en'): string {
  if (question.qtype === 'mcq') {
    const opts = spokenOptionsText(question, number, lang)
    return `${Q_WORD[lang]} ${number}: ${question.prompt} ${opts}`.trim()
  }
  if (question.qtype === 'numeric') {
    const hint = lang === 'hi'
      ? `मेरा जवाब है के बाद संख्या बोलें${question.unit ? `, ${question.unit} में` : ''}।`
      : lang === 'mr'
        ? `माझे उत्तर आहे नंतर संख्या सांगा${question.unit ? `, ${question.unit} मध्ये` : ''}.`
        : lang === 'hinglish'
          ? `My answer is ke baad number boliye${question.unit ? `, ${question.unit} mein` : ''}.`
          : `Say my answer is, then the number${question.unit ? `, in ${question.unit}` : ''}.`
    return `${Q_WORD[lang]} ${number}: ${question.prompt} ${hint}`
  }
  const hint = lang === 'hi'
    ? 'मेरा जवाब है के बाद अपना उत्तर बोलें।'
    : lang === 'mr'
      ? 'माझे उत्तर आहे नंतर तुमचे उत्तर सांगा.'
      : lang === 'hinglish'
        ? 'My answer is ke baad apna jawab boliye.'
        : 'Say my answer is, followed by your answer.'
  return `${Q_WORD[lang]} ${number}: ${question.prompt} ${hint}`
}
