import type { Question } from '../types'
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
