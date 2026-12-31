/**
 * Temporary, session-scoped conversational context for the voice assistant.
 *
 * IMPORTANT:
 * - This module holds UI/conversation context ONLY (current page, topic, section, question cursor,
 *   and recent spoken/typed turns).
 * - It is NEVER treated as verified academic mastery, progress, or assessment evidence.
 * - Passwords and auth-form utterances are never recorded here.
 * - Cleared automatically on sign-out so context never leaks between students.
 */

export interface ConversationTurn {
  role: 'user' | 'assistant'
  content: string
}

export type AssessmentUiState = 'none' | 'in_progress' | 'submitted'

export interface VoicePageContext {
  page?: string
  class_level?: number
  subject?: string
  chapter_title?: string
  topic_id?: number
  topic_title?: string
  section_index?: number
  section_heading?: string
  question_index?: number
  question_count?: number
  assessment_state?: AssessmentUiState
}

export const MAX_CONVERSATION_TURNS = 6
const MAX_TURN_CHARS = 600

let historyBuffer: ConversationTurn[] = []

export function getConversationHistory(): ConversationTurn[] {
  return historyBuffer.slice(-MAX_CONVERSATION_TURNS)
}

export function recordConversationTurn(role: 'user' | 'assistant', raw: string) {
  const content = raw.trim().slice(0, MAX_TURN_CHARS)
  if (!content) return
  historyBuffer = [...historyBuffer, { role, content }].slice(-MAX_CONVERSATION_TURNS)
}

export function clearConversationHistory() {
  historyBuffer = []
}

export function sanitizePageContext(ctx: VoicePageContext): VoicePageContext {
  const out: VoicePageContext = {}
  if (ctx.page) out.page = ctx.page.slice(0, 40)
  if (ctx.class_level === 11 || ctx.class_level === 12) out.class_level = ctx.class_level
  if (ctx.subject) out.subject = ctx.subject.toLowerCase().slice(0, 40)
  if (ctx.chapter_title) out.chapter_title = ctx.chapter_title.slice(0, 160)
  if (typeof ctx.topic_id === 'number' && Number.isInteger(ctx.topic_id) && ctx.topic_id > 0) out.topic_id = ctx.topic_id
  if (ctx.topic_title) out.topic_title = ctx.topic_title.slice(0, 160)
  if (typeof ctx.section_index === 'number' && Number.isInteger(ctx.section_index) && ctx.section_index >= -1) {
    out.section_index = ctx.section_index
  }
  if (ctx.section_heading) out.section_heading = ctx.section_heading.slice(0, 160)
  if (typeof ctx.question_index === 'number' && Number.isInteger(ctx.question_index) && ctx.question_index >= 0) {
    out.question_index = ctx.question_index
  }
  if (typeof ctx.question_count === 'number' && Number.isInteger(ctx.question_count) && ctx.question_count >= 0) {
    out.question_count = ctx.question_count
  }
  if (ctx.assessment_state === 'none' || ctx.assessment_state === 'in_progress' || ctx.assessment_state === 'submitted') {
    out.assessment_state = ctx.assessment_state
  }
  return out
}
