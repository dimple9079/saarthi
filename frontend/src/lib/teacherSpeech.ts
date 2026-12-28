import type { AskResult, AISource } from './types'

const sourceLabel = (s: AISource) => `${s.topic_title}, ${s.section} (${s.subject}, ${s.chapter_title})`

/**
 * What SAARTHI reads aloud (or announces) for an AI Teacher result. Spoken output always states whether the
 * text is AI-generated and which approved lesson sections it is based on, so a listener can tell a generated
 * explanation from verified lesson text and from "no answer available".
 */
export function spokenTeacherResult(result: AskResult): string {
  if (result.outcome === 'answered') {
    const sources = result.sources.length ? ` Sources: ${result.sources.map(sourceLabel).join('; ')}.` : ''
    return `${result.answer ?? ''} ${result.message}${sources}`.replace(/\s+/g, ' ').trim()
  }
  if (result.outcome === 'no_content') return result.message.trim()
  const passages = result.lesson_passages
    .map((p) => `From your approved lesson ${sourceLabel(p.source)}: ${p.text}`)
    .join(' ')
  return `${result.message} ${passages}`.replace(/\s+/g, ' ').trim()
}
