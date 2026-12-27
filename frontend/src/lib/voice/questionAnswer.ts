import type { Question } from '../types'
import type { VoiceLang } from './messages'
import { parseSpokenNumber } from './spokenNumber'

export interface VoiceAnswerCandidate {
  questionId: number
  questionNumber: number
  qtype: Question['qtype']
  value: string
  spoken: string
}

export function resolveVoiceAnswer(
  question: Question,
  index: number,
  value: string,
  optionOnly: boolean,
): { candidate: VoiceAnswerCandidate } | { error: string } {
  const questionNumber = index + 1
  if (optionOnly && question.qtype !== 'mcq') {
    return { error: `Question ${questionNumber} expects a typed or spoken answer, not an option.` }
  }
  if (question.qtype === 'mcq') {
    const wanted = value.toLowerCase().replace(/^option\s+/, '').trim()
    const byId = question.options?.find((option) => option.id.toLowerCase() === wanted)
    const matches = question.options?.filter((option) => option.text.toLowerCase().startsWith(wanted)) ?? []
    const selected = byId ?? (matches.length === 1 ? matches[0] : undefined)
    if (!selected) {
      return { error: matches.length > 1
        ? `That could match more than one choice for question ${questionNumber}. Say the option letter.`
        : `I could not match that to an option for question ${questionNumber}. Say option A, B, C, or D.` }
    }
    return {
      candidate: {
        questionId: question.id, questionNumber, qtype: question.qtype, value: selected.id,
        spoken: `option ${selected.id}: ${selected.text}`,
      },
    }
  }
  if (optionOnly) return { error: `Question ${questionNumber} expects a written answer, not an option.` }
  if (question.qtype === 'numeric') {
    const number = parseSpokenNumber(value)
    if (number === null) return { error: 'I could not understand that as a number. Say it again, or type the answer.' }
    return {
      candidate: { questionId: question.id, questionNumber, qtype: question.qtype, value: number, spoken: number },
    }
  }
  const answer = value.trim()
  if (!answer) return { error: `I did not hear an answer for question ${questionNumber}. Say it again or type it.` }
  if (answer.length > 100) return { error: 'That answer is longer than the 100-character limit. Shorten it or type it.' }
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
