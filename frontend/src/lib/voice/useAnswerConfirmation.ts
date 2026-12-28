import { useCallback, useState } from 'react'
import type { Question } from '../types'
import { say, type VoiceLang } from './messages'
import { dispatchVoiceAnswer, resolveVoiceAnswer, type VoiceAnswerCandidate } from './questionAnswer'

export function useAnswerConfirmation(questions: Question[], language: VoiceLang = 'en') {
  const [pending, setPending] = useState<VoiceAnswerCandidate | null>(null)

  const propose = useCallback((index: number, value: string, optionOnly: boolean) => {
    const question = questions[index]
    if (!question) return say('answer_no_active', language)
    const resolution = resolveVoiceAnswer(question, index, value, optionOnly, language)
    if ('error' in resolution) return resolution.error
    setPending(resolution.candidate)
    const target = language === 'hi'
      ? `${resolution.candidate.spoken}, प्रश्न ${index + 1}`
      : language === 'mr'
        ? `${resolution.candidate.spoken}, प्रश्न क्रमांक ${index + 1}`
        : `${resolution.candidate.spoken}, question ${index + 1}`
    return say('answer_heard', language, target)
  }, [language, questions])

  const correct = useCallback((value: string) => {
    if (!pending) return say('answer_nothing_pending', language)
    const index = questions.findIndex((question) => question.id === pending.questionId)
    const question = questions[index]
    if (!question) {
      setPending(null)
      return say('answer_question_missing', language)
    }
    const resolution = resolveVoiceAnswer(question, index, value, false, language)
    if ('error' in resolution) return resolution.error
    setPending(resolution.candidate)
    const target = language === 'hi'
      ? `${resolution.candidate.spoken}, प्रश्न ${index + 1}`
      : language === 'mr'
        ? `${resolution.candidate.spoken}, प्रश्न क्रमांक ${index + 1}`
        : `${resolution.candidate.spoken}, question ${index + 1}`
    return say('answer_heard', language, target)
  }, [language, pending, questions])

  const confirm = useCallback(() => {
    if (!pending) return say('answer_nothing_pending', language)
    dispatchVoiceAnswer(pending)
    setPending(null)
    const target = language === 'hi'
      ? `${pending.spoken}, प्रश्न ${pending.questionNumber}`
      : language === 'mr'
        ? `${pending.spoken}, प्रश्न क्रमांक ${pending.questionNumber}`
        : `${pending.spoken}, question ${pending.questionNumber}`
    return say('answer_entered', language, target)
  }, [language, pending])

  const cancel = useCallback(() => {
    if (!pending) return say('answer_nothing_pending', language)
    const number = pending.questionNumber
    setPending(null)
    return say('answer_discarded', language, String(number))
  }, [language, pending])

  return { pending, propose, correct, confirm, cancel }
}
