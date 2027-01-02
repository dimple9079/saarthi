import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAnnounce } from '../a11y'
import { api, ApiError } from '../api'
import { useAuth } from '../auth'
import type { ClassSummary, ProgressSummary, SubjectChapters, User } from '../types'
import { matchTopics, normalise, parseCommand, type Intent } from './intents'
import { clearConversationHistory, getConversationHistory, recordConversationTurn, sanitizePageContext, type VoicePageContext } from './context'
import {
  WORKFLOW_COMPLETE_EVENT,
  advanceWorkflow,
  clearWorkflow,
  describeWorkflowStep,
  detectWorkflowSteps,
  isAdvanceWorkflowCommand,
  isPauseWorkflowCommand,
  isStayHereCommand,
  cancelWorkflowWithSummary,
  getActiveWorkflow,
  pauseWorkflow,
  peekNextWorkflowStep,
  restoreWorkflow,
  resumePausedWorkflow,
  startWorkflow,
  workflowRoute,
  type WorkflowStep,
} from './workflow'
import { detectExplicitResponseLanguageRequest, detectUtteranceLanguage } from './languageDetect'
import { say, SPEECH_LANG, type VoiceLang } from './messages'
import { VoiceSession, type Recognition, type StopReason, type VoiceState } from './session'
import { INTERRUPT_INTENTS, getHeadphoneMode, setHeadphoneMode } from './headphoneMode'
import { reply as pageReply } from './replies'
import { rememberedVoiceLanguages, rememberVoiceLanguages } from './rememberedLanguage'

export type PageAction =
  | 'next_question' | 'previous_question' | 'repeat' | 'read_options' | 'check_answer' | 'submit' | 'next_topic' | 'previous_topic'
  | 'select_option' | 'dictate_answer' | 'confirm_answer' | 'correct_answer' | 'cancel_answer'
  | 'edit_answer'
  | 'dictate_question' | 'send_question' | 'start_lesson'
  | 'next_section' | 'previous_section' | 'resume_lesson' | 'mark_complete' | 'focus_email' | 'focus_password' | 'focus_name' | 'focus_class' | 'use_demo'
  | 'set_language' | 'help' | 'confirmation_prompt' | 'logout' | 'logout_all'
  | 'explain_graph' | 'graph_axes' | 'graph_next_point' | 'graph_prev_point' | 'graph_start_point'
  | 'graph_interval' | 'graph_value_at' | 'graph_increasing' | 'graph_extrema'
  | 'graph_slope' | 'graph_intersection' | 'graph_compare' | 'graph_simple'
  | 'math_read_all' | 'math_read_current' | 'math_explain_current' | 'math_where_am_i'
  | 'math_enter_role' | 'math_enter_inside' | 'math_go_out' | 'math_next' | 'math_previous' | 'math_reset'
  | 'lab_start' | 'lab_components' | 'lab_set_voltage' | 'lab_scale_voltage'
  | 'lab_set_resistance' | 'lab_scale_resistance' | 'lab_current' | 'lab_compare'
  | 'lab_explain_why' | 'lab_repeat' | 'lab_quiz' | 'lab_pause' | 'lab_resume'
  | 'start_quiz' | 'quiz_hint' | 'stop_quiz'
type Handlers = Partial<Record<PageAction, (arg?: string) => string | void>>

interface AvailableTopic {
  id: number
  title: string
  title_hi: string | null
  chapter_id: number
  chapter_title: string
  subject_slug: string
  class_level: number
}

function topicsForContext(path: string, currentTopicId: string | undefined, all: AvailableTopic[]): AvailableTopic[] {
  const chapterId = path.match(/^\/chapters\/(\d+)/)?.[1]
    ?? (currentTopicId ? String(all.find((t) => t.id === Number(currentTopicId))?.chapter_id ?? '') : '')
  if (chapterId) return all.filter((t) => t.chapter_id === Number(chapterId))
  const subject = path.match(/^\/class\/(11|12)\/(physics|chemistry|biology|mathematics)$/)
  if (subject) return all.filter((t) => t.class_level === Number(subject[1]) && t.subject_slug === subject[2])
  return all
}

interface VoiceCtx {
  run: (text: string, viaSpeech?: boolean) => Promise<string>
  register: (h: Handlers) => () => void
  registerDiagram: (handler: (text: string) => string | null) => () => void
  setContext: (ctx: VoicePageContext) => () => void
  listening: boolean
  voiceState: VoiceState
  /** Last microphone/recognition problem, shown as visible text so it never depends on speech output alone. */
  voiceError: string | null
  startListening: () => void
  stopListening: () => void
  toggleSession: () => void
  /** Speak an asynchronous result (feedback, score, AI answer) when a voice session is active (or when forced). */
  tell: (text: string, forceSpeak?: boolean, onDone?: () => void) => boolean
  /** True while a voice session is listening (used to leave a short listening gap between narrated sections). */
  sessionActive: () => boolean
}
const Ctx = createContext<VoiceCtx>({
  run: async () => '',
  register: () => () => {},
  registerDiagram: () => () => {},
  setContext: () => () => {},
  listening: false,
  voiceState: 'idle',
  voiceError: null,
  startListening: () => {},
  stopListening: () => {},
  toggleSession: () => {},
  tell: () => false,
  sessionActive: () => false,
})
export const useVoice = () => useContext(Ctx)

/** Pages call this to expose their own actions (next question, submit, repeat...) to commands. */
export function usePageCommands(handlers: Handlers) {
  const { register } = useVoice()
  const ref = useRef(handlers)
  ref.current = handlers
  useEffect(() => {
    const proxy: Handlers = {}
    for (const k of Object.keys(handlers) as PageAction[]) proxy[k] = (arg) => ref.current[k]?.(arg)
    return register(proxy)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [register, Object.keys(handlers).sort().join(',')])
}

/**
 * Pages call this to share temporary, non-authoritative UI context (subject, chapter, topic, lesson section,
 * question cursor, assessment UI state) with the context-aware voice agent. Never treated as academic evidence.
 */
export function useVoiceContext(ctx: VoicePageContext) {
  const { setContext } = useVoice()
  const key = JSON.stringify(sanitizePageContext(ctx))
  useEffect(() => {
    return setContext(JSON.parse(key) as VoicePageContext)
  }, [setContext, key])
}

/**
 * Registers the currently mounted Scientific Diagram Explorer command handler with VoiceProvider.
 * Automatically unregisters on unmount or when switching topics so stale handlers never fire.
 */
export function useDiagramCommands(explorer: { handleCommand: (raw: string) => string | null } | null) {
  const { registerDiagram } = useVoice()
  useEffect(() => {
    if (!explorer) return
    return registerDiagram((text) => explorer.handleCommand(text))
  }, [registerDiagram, explorer])
}

// Single authoritative speech-operation identity: prevents a cancelled utterance's stale
// onend/onerror/timer callback from releasing the mic or mutating state for a newer utterance.
let activeSpeechGen = 0
let activeFallbackTimer: ReturnType<typeof setTimeout> | undefined
let activeExtraTimer: ReturnType<typeof setTimeout> | undefined

/** The utterance sequence currently being spoken, tracked per chunk so it can be paused and resumed reliably. */
interface SpeechJob { parts: string[]; index: number; lang: VoiceLang; onDone?: () => void }
let activeJob: SpeechJob | null = null
let pausedJob: SpeechJob | null = null

/**
 * Window event fired when speech is stopped, paused or superseded, so long-running narration (lesson player)
 * can update its state. detail.state is 'stopped' | 'paused' | 'resumed' | 'superseded'.
 */
export const SPEECH_EVENT = 'saarthi:speech'
export const SNAP_CAMERA_EVENT = 'saarthi:snap-camera'
type SpeechEventState = 'stopped' | 'paused' | 'resumed' | 'superseded'
function emitSpeech(state: SpeechEventState) {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(SPEECH_EVENT, { detail: { state } }))
}

function clearSpeechTimers() {
  if (activeFallbackTimer !== undefined) {
    window.clearTimeout(activeFallbackTimer)
    activeFallbackTimer = undefined
  }
  if (activeExtraTimer !== undefined) {
    window.clearTimeout(activeExtraTimer)
    activeExtraTimer = undefined
  }
}

export function cancelSpeech() {
  activeSpeechGen += 1
  clearSpeechTimers()
  activeJob = null
  pausedJob = null
  const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined
  synth?.cancel()
  emitSpeech('stopped')
}

/**
 * Pause the current speech at the chunk being spoken. Chrome's speechSynthesis.pause() is unreliable for long
 * text, so the remaining chunks are kept and re-spoken on resume. Returns false when nothing is being spoken.
 */
export function pauseSpeech(): boolean {
  const job = activeJob
  if (!job) return false
  activeJob = null
  activeSpeechGen += 1
  clearSpeechTimers()
  pausedJob = { ...job, parts: job.parts.slice(job.index), index: 0 }
  window.speechSynthesis?.cancel()
  emitSpeech('paused')
  return true
}

export function hasPausedSpeech() {
  return pausedJob !== null
}

/** Resume speech paused with pauseSpeech(). `after` runs once the resumed speech finishes. */
export function resumeSpeech(after?: () => void): boolean {
  const job = pausedJob
  if (!job) return false
  pausedJob = null
  const onDone = () => { job.onDone?.(); after?.() }
  const ok = speakParts(job.parts, job.lang, onDone)
  if (ok) emitSpeech('resumed')
  return ok
}

function chunkText(text: string) {
  return text.match(/.{1,180}(\s|$)|\S+/gs) ?? [text]
}

/** Speak a response with browser speech synthesis. Long text is chunked and guarded by a generation token. */
export function speak(text: string, lang: VoiceLang, onDone?: () => void) {
  return speakParts(chunkText(text), lang, onDone)
}

const warnedMissingVoiceLangs = new Set<string>()

/** Pick the best installed Indian English / Hindi / Marathi voice when exposed by the browser. */
function pickVoiceForLang(
  synth: SpeechSynthesis,
  lang: VoiceLang,
): { voice: SpeechSynthesisVoice | null; matchedRequested: boolean } {
  if (typeof synth.getVoices !== 'function') return { voice: null, matchedRequested: false }
  const voices = synth.getVoices()
  if (!voices.length) return { voice: null, matchedRequested: false }
  const target = SPEECH_LANG[lang].toLowerCase()
  const prefix = target.split('-')[0]
  const exact = voices.find((v) => v.lang.toLowerCase() === target)
  if (exact) return { voice: exact, matchedRequested: true }
  const pref = voices.find((v) => v.lang.toLowerCase().startsWith(prefix))
  if (pref) return { voice: pref, matchedRequested: true }
  const fallback = voices.find((v) => v.lang.toLowerCase() === 'en-in') ?? voices[0]
  return { voice: fallback ?? null, matchedRequested: false }
}

function speakParts(parts: string[], lang: VoiceLang, onDone?: () => void) {
  const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined
  if (!synth || typeof SpeechSynthesisUtterance === 'undefined') return false
  const superseded = activeJob !== null
  const gen = ++activeSpeechGen
  clearSpeechTimers()
  synth.cancel()
  const job: SpeechJob = { parts, index: 0, lang, onDone }
  activeJob = job
  if (superseded) emitSpeech('superseded')
  let finished = false
  const finish = () => {
    if (finished || gen !== activeSpeechGen) return
    finished = true
    clearSpeechTimers()
    if (activeJob === job) activeJob = null
    onDone?.()
  }
  const length = parts.reduce((n, p) => n + p.length, 0)
  // Some browsers never fire onend, which would otherwise leave the microphone held indefinitely.
  if (onDone) {
    activeFallbackTimer = window.setTimeout(() => {
      if (gen !== activeSpeechGen) return
      if (!synth.speaking) finish()
      else activeExtraTimer = window.setTimeout(finish, 60_000)
    }, Math.max(3000, length * 90))
  }
  try {
    const { voice: preferredVoice } = pickVoiceForLang(synth, lang)
    parts.forEach((part, i) => {
      const u = new SpeechSynthesisUtterance(part)
      u.lang = preferredVoice?.lang ?? SPEECH_LANG[lang]
      if (preferredVoice) u.voice = preferredVoice
      u.onstart = () => { if (activeJob === job) job.index = i }
      if (i === parts.length - 1) {
        u.onend = finish
        u.onerror = finish
      }
      synth.speak(u)
    })
  } catch {
    activeSpeechGen += 1
    clearSpeechTimers()
    if (activeJob === job) activeJob = null
    return false
  }
  return true
}

function visibleHeadings(): HTMLElement[] {
  const main = document.querySelector('main')
  if (!main) return []
  return [...main.querySelectorAll<HTMLElement>('h1, h2, h3')].filter((el) => {
    if (el.closest('[aria-hidden="true"]')) return false
    return Boolean(el.textContent?.trim())
  })
}

function readPageOverview(): string {
  const main = document.querySelector('main')
  if (!main) return ''
  const title = main.querySelector<HTMLElement>('h1')?.textContent?.trim()
  const lead = [...main.querySelectorAll<HTMLElement>('p')]
    .filter((p) => !p.closest('[aria-hidden="true"]'))
    .map((p) => p.textContent?.trim() ?? '')
    .find((t) => t.length >= 20)
  const sections = visibleHeadings()
    .filter((h) => h.tagName !== 'H1')
    .map((h) => h.textContent!.trim())
    .slice(0, 8)
  const actions = [...new Set(
    [...main.querySelectorAll<HTMLElement>('button, nav[aria-label] a[href]')]
      .filter((el) => !el.closest('[aria-hidden="true"]') && !el.closest('nav[aria-label="Breadcrumb"]'))
      .map((el) => el.textContent?.trim() ?? '')
      .filter((t) => t.length > 0 && t.length <= 60),
  )].slice(0, 6)
  const parts: string[] = []
  if (title) parts.push(title)
  if (lead) parts.push(lead.length > 220 ? `${lead.slice(0, 217).trim()}...` : lead)
  if (sections.length) parts.push(`Sections: ${sections.join(', ')}.`)
  if (actions.length) parts.push(`Available actions: ${actions.join(', ')}.`)
  if (!parts.length) return main.innerText.replace(/^\s*\/\s*$/gm, '').trim()
  return parts.join(' ')
}

const STOP_KEY: Record<StopReason, Parameters<typeof say>[0]> = {
  user: 'session_ended',
  silence: 'session_silence',
  mic_denied: 'mic_denied',
  mic_missing: 'mic_missing',
  mic_network: 'mic_network',
  mic_error: 'mic_error',
}

const LANG_LABEL: Record<VoiceLang, string> = {
  en: 'English',
  hi: 'Hindi',
  hinglish: 'Hinglish',
  mr: 'Marathi',
}

const FIELD_LABEL: Record<'content_language' | 'explanation_language' | 'voice_command_language' | 'voice_response_language', string> = {
  content_language: 'Lesson language',
  explanation_language: 'AI Teacher explanation language',
  voice_command_language: 'Voice command language',
  voice_response_language: 'Voice response language',
}

const ACTION_LABEL: Record<PageAction, string> = {
  next_question: 'Next question', previous_question: 'Previous question', repeat: 'Repeat', read_options: 'Read options', check_answer: 'Check answer',
  submit: 'Submit', next_topic: 'Next topic', previous_topic: 'Previous topic',
  select_option: 'Select an option', dictate_answer: 'Answer', confirm_answer: 'Confirm answer',
  correct_answer: 'Correct answer', cancel_answer: 'Cancel answer', start_lesson: 'Start lesson', resume_lesson: 'Resume lesson',
  dictate_question: 'Question', send_question: 'Send question', next_section: 'Next section', previous_section: 'Previous section',
  focus_email: 'Email', focus_password: 'Password', focus_name: 'Name', focus_class: 'Class', use_demo: 'Demo account', help: 'Help',
  set_language: 'Change language setting', confirmation_prompt: 'Confirmation', edit_answer: 'Edit answer', mark_complete: 'Mark lesson completed', logout: 'Sign out', logout_all: 'Sign out of all devices',
  explain_graph: 'Explain graph', graph_axes: 'Describe axes', graph_next_point: 'Next graph point', graph_prev_point: 'Previous graph point',
  graph_start_point: 'Starting graph point', graph_interval: 'Graph interval', graph_value_at: 'Graph value', graph_increasing: 'Increasing intervals',
  graph_extrema: 'Graph extrema', graph_slope: 'Graph slope', graph_intersection: 'Graph intersection', graph_compare: 'Compare graphs', graph_simple: 'Simple graph explanation',
  math_read_all: 'Read equation', math_read_current: 'Read current component', math_explain_current: 'Explain current component',
  math_where_am_i: 'Where am I', math_enter_role: 'Enter equation part', math_enter_inside: 'Go inside equation',
  math_go_out: 'Exit equation part', math_next: 'Next component', math_previous: 'Previous component', math_reset: 'Start of equation',
  lab_start: "Ohm's Law experiment", lab_components: 'Circuit components', lab_set_voltage: 'Set voltage',
  lab_scale_voltage: 'Scale voltage', lab_set_resistance: 'Set resistance', lab_scale_resistance: 'Scale resistance',
  lab_current: 'Current reading', lab_compare: 'Compare observations', lab_explain_why: 'Explain current change',
  lab_repeat: 'Repeat experiment', lab_quiz: 'Experiment quiz', lab_pause: 'Pause experiment', lab_resume: 'Resume experiment',
  start_quiz: 'Start interactive quiz', quiz_hint: 'Quiz hint', stop_quiz: 'Stop interactive quiz',
}

type RecognitionCtor = new () => Recognition
type SpeechWindow = Window & { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor }

/**
 * Class to open for "open <subject>" when no class was spoken: the student's own class if it has approved
 * topics for the subject, otherwise the only class that does, otherwise the student's class.
 */
export function pickSubjectClass(subject: string, userClass: number | null | undefined, topics: { subject_slug: string; class_level: number }[] | null): 11 | 12 {
  const own: 11 | 12 = userClass === 12 ? 12 : 11
  if (!topics) return own
  const classes = new Set(topics.filter((t) => t.subject_slug === subject).map((t) => t.class_level))
  if (classes.has(own) || classes.size === 0) return own
  return classes.has(11) ? 11 : 12
}

export function speechRecognitionAvailable() {
  if (typeof window === 'undefined') return false
  const w = window as SpeechWindow
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition)
}

export function formatProgressReply(progress: ProgressSummary, lang: VoiceLang): string {
  const parts = [pageReply('progress_summary', lang, progress.topics_completed, progress.available_topics, progress.topics_started)]
  const assessments = progress.assessments ?? []
  if (assessments.length > 0) {
    const passedCount = assessments.filter((a) => a.passed).length
    const top = assessments.reduce((best, cur) => {
      const bestRatio = best.total > 0 ? best.best_score / best.total : 0
      const curRatio = cur.total > 0 ? cur.best_score / cur.total : 0
      return curRatio > bestRatio ? cur : best
    })
    parts.push(pageReply('progress_assessment_summary', lang, assessments.length, passedCount, `${top.best_score}/${top.total} (${top.topic_title})`))
    const weak = assessments.filter((a) => !a.passed).slice(0, 3).map((a) => a.topic_title)
    if (weak.length > 0) {
      parts.push(pageReply('progress_weak_areas', lang, weak.join(', ')))
    }
  }
  const resumeTarget = progress.recent.find((r) => r.lesson_status !== 'completed') ?? progress.recent[0]
  if (resumeTarget) {
    parts.push(pageReply('progress_resume_rec', lang, resumeTarget.topic_title))
  }
  return parts.join(' ')
}

export interface AdaptiveSummary {
  has_evidence: boolean
  completed_chapters?: string[]
  topics_to_revise?: string[]
  weak_topics: {
    topic_id: number
    topic_title: string
    status: string
    recommended_difficulty: string
    explanation: string
    improvement_delta_percent?: number | null
    repeated_mistake_count?: number
    hints_used?: number
    alternative_explanation_recommended?: boolean
  }[]
  recommendations: { action_type: string; topic_id: number; topic_title: string; recommended_difficulty: string; reason: string; next_step: string }[]
}

export function formatAdaptiveReply(summary: AdaptiveSummary, lang: VoiceLang): string {
  const parts: string[] = []
  if (summary.completed_chapters && summary.completed_chapters.length > 0) {
    const chNames = summary.completed_chapters.slice(0, 3).join(', ')
    parts.push(
      lang === 'hi' ? `पूर्ण अध्याय: ${chNames}।`
        : lang === 'hinglish' ? `Completed chapters: ${chNames}.`
          : lang === 'mr' ? `पूर्ण प्रकरणे: ${chNames}.`
            : `Completed chapters: ${chNames}.`,
    )
  }
  if (summary.weak_topics.length > 0) {
    const names = summary.weak_topics.slice(0, 3).map((t) => t.topic_title).join(', ')
    parts.push(
      lang === 'hi' ? `दोहराने योग्य कमजोर विषय: ${names}।`
        : lang === 'hinglish' ? `Revision ke liye weak topics: ${names}.`
          : lang === 'mr' ? `पुन्हा अभ्यासासाठी कमकुवत विषय: ${names}.`
            : `Topics needing review: ${names}.`,
    )
    const repeated = summary.weak_topics.filter((t) => (t.repeated_mistake_count ?? 0) > 0)
    if (repeated.length > 0) {
      const total = repeated.reduce((sum, t) => sum + (t.repeated_mistake_count ?? 0), 0)
      parts.push(
        lang === 'hi' ? `${total} प्रश्नों में बार-बार गलती हुई है।`
          : lang === 'hinglish' ? `${total} questions mein baar-baar galti hui hai.`
            : lang === 'mr' ? `${total} प्रश्नांमध्ये पुन्हा चुका झाल्या आहेत.`
              : `You have repeated mistakes on ${total} practice question(s).`,
      )
    }
    const deltaTopic = summary.weak_topics.find((t) => typeof t.improvement_delta_percent === 'number')
    if (deltaTopic && typeof deltaTopic.improvement_delta_percent === 'number') {
      const d = deltaTopic.improvement_delta_percent
      const trend = d > 0 ? `+${d}%` : `${d}%`
      parts.push(
        lang === 'hi' ? `${deltaTopic.topic_title} में पिछली परीक्षा की तुलना में ${trend} बदलाव।`
          : lang === 'hinglish' ? `${deltaTopic.topic_title} mein pichhle test ke comparison mein ${trend} change.`
            : lang === 'mr' ? `${deltaTopic.topic_title} मध्ये मागील चाचणीच्या तुलनेत ${trend} बदल.`
              : `${deltaTopic.topic_title} changed by ${trend} compared with your previous test.`,
      )
    }
    const hintTopics = summary.weak_topics.filter((t) => (t.hints_used ?? 0) >= 2)
    if (hintTopics.length > 0) {
      const totalHints = hintTopics.reduce((sum, t) => sum + (t.hints_used ?? 0), 0)
      parts.push(
        lang === 'hi' ? `इन विषयों में ${totalHints} बार संकेत लिए गए हैं, इसलिए वैकल्पिक आसान व्याख्या की सलाह दी जाती है।`
          : lang === 'hinglish' ? `In topics mein ${totalHints} hints liye gaye hain, isliye alternative explanation recommend ki jaati hai.`
            : lang === 'mr' ? `या विषयांमध्ये ${totalHints} वेळा संकेत घेतले गेले आहेत, त्यामुळे पर्यायी स्पष्टीकरण सुचवले जाते.`
              : `${totalHints} hints were used on these topics, so an alternative explanation is recommended.`,
      )
    }
  } else if (!summary.has_evidence) {
    parts.push(
      lang === 'hi' ? 'अभी कोई अभ्यास या टेस्ट डेटा नहीं है।'
        : lang === 'hinglish' ? 'Abhi koi practice ya assessment evidence nahi hai.'
          : lang === 'mr' ? 'अजून कोणताही सराव किंवा चाचणी पुरावा नाही.'
            : 'No practice or assessment evidence has been recorded yet.',
    )
  }
  const top = summary.recommendations[0]
  if (top) {
    parts.push(`${top.reason} ${top.next_step}`)
  } else {
    parts.push(
      lang === 'hi' ? 'डैशबोर्ड से कोई विषय चुनकर शुरुआत करें।'
        : lang === 'hinglish' ? 'Dashboard se koi topic chun kar shuru kijiye.'
          : 'Open a topic from the dashboard to begin.',
    )
  }
  return parts.join(' ')
}

export function VoiceProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate()
  const location = useLocation()
  const announce = useAnnounce()
  const auth = useAuth()
  const user = auth.user
  const setUser = auth.setUser
  const logout = auth.logout
  const logoutAll = auth.logoutAll
  // Signed out (sign-in and registration pages): use the languages last used on this device.
  const remembered = rememberedVoiceLanguages()
  const voiceCommandLanguage = (user?.voice_command_language ?? remembered.command) as VoiceLang
  const voiceResponseLanguage = (user?.voice_response_language ?? remembered.response) as VoiceLang
  useEffect(() => {
    if (user) rememberVoiceLanguages({ command: voiceCommandLanguage, response: voiceResponseLanguage })
  }, [user, voiceCommandLanguage, voiceResponseLanguage])
  const commandLangRef = useRef<VoiceLang>(voiceCommandLanguage)
  commandLangRef.current = voiceCommandLanguage
  const responseLangRef = useRef<VoiceLang>(voiceResponseLanguage)
  responseLangRef.current = voiceResponseLanguage
  const handlers = useRef<Handlers>({})
  const diagramHandlerRef = useRef<((text: string) => string | null) | null>(null)
  const activeStemRef = useRef<{
    solution: {
      subject: string
      problem_type: string
      answer: string
      unit: string | null
      spoken_summary: string
      steps: { index: number; label: string; expression: string; explanation: string }[]
    }
    stepIndex: number
  } | null>(null)
  const registerDiagram = useCallback((handler: (text: string) => string | null) => {
    diagramHandlerRef.current = handler
    return () => {
      // Identity guard: never let an unmounting topic clear a newly mounted topic's handler.
      if (diagramHandlerRef.current === handler) diagramHandlerRef.current = null
    }
  }, [])
  const pageContextRef = useRef<VoicePageContext>({})
  const topics = useRef<AvailableTopic[] | null>(null)
  const pathRef = useRef(location.pathname)
  pathRef.current = location.pathname
  // A consequential action (assessment submission) waiting for a spoken or typed "yes".
  const pending = useRef<{ action: PageAction; path: string; expires: number; prompt: string } | null>(null)
  const agentInFlightRef = useRef<{ key: string; at: number } | null>(null)
  const restoredContextUserIdRef = useRef<number | null>(null)
  const contextReqIdRef = useRef(0)
  const restoredAgentContextRef = useRef<{
    subject?: string | null
    topic_id?: number | null
    last_action?: string | null
    last_result_summary?: string | null
    pending_plan?: string[]
    plan_index?: number
    expired?: boolean
  } | null>(null)
  const autoAdvanceTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const cancelAutoAdvance = useCallback(() => {
    if (autoAdvanceTimer.current !== null) {
      window.clearTimeout(autoAdvanceTimer.current)
      autoAdvanceTimer.current = null
    }
  }, [])
  const lastReply = useRef('')
  const sessionRef = useRef<VoiceSession | null>(null)
  const previousUser = useRef(user)
  const headingIdxRef = useRef(-1)
  const runRef = useRef<(text: string, viaSpeech?: boolean) => Promise<string>>(async () => '')
  const [listening, setListening] = useState(false)
  const [voiceState, setVoiceState] = useState<VoiceState>('idle')
  const [voiceError, setVoiceError] = useState<string | null>(null)

  useEffect(() => { headingIdxRef.current = -1; pausedJob = null }, [location.pathname])

  const register = useCallback((h: Handlers) => {
    handlers.current = h
    return () => { if (handlers.current === h) handlers.current = {} }
  }, [])

  const setContext = useCallback((ctx: VoicePageContext) => {
    const clean = sanitizePageContext(ctx)
    pageContextRef.current = clean
    return () => {
      if (pageContextRef.current === clean) pageContextRef.current = {}
    }
  }, [])

  const tell = useCallback((text: string, forceSpeak = false, onDone?: () => void) => {
    if (!text.trim()) return false
    const s = sessionRef.current
    const active = Boolean(s?.active)
    if (!active && !forceSpeak) return false
    const lang = responseLangRef.current
    if (s?.active) {
      s.noteSpoken(text)
      s.hold('speaking', true)
    }
    const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined
    if (synth && (lang === 'hi' || lang === 'mr') && !warnedMissingVoiceLangs.has(lang)) {
      const { matchedRequested } = pickVoiceForLang(synth, lang)
      if (!matchedRequested && typeof synth.getVoices === 'function' && synth.getVoices().length > 0) {
        warnedMissingVoiceLangs.add(lang)
        const langName = lang === 'hi' ? 'Hindi' : 'Marathi'
        announce(
          `A native ${langName} system voice is not installed on this device. Falling back to an available voice and text announcements.`,
          'assertive',
        )
      }
    }
    const spoke = speak(text, lang, () => {
      if (s?.active) s.release()
      onDone?.()
    })
    if (!spoke) {
      announce(text)
      if (s?.active) s.release()
    }
    return spoke
  }, [announce])

  const sessionActive = useCallback(() => Boolean(sessionRef.current?.active), [])

  const stopListening = useCallback(() => {
    cancelSpeech()
    const s = sessionRef.current
    sessionRef.current = null
    if (s?.active) s.stop('user')
    setListening(false)
    setVoiceState('stopped')
  }, [])

  const startListening = useCallback(() => {
    if (sessionRef.current?.active) return
    setVoiceError(null)
    const w = window as SpeechWindow
    const RecognitionCtor = w.SpeechRecognition ?? w.webkitSpeechRecognition
    if (!RecognitionCtor) {
      const m = say('no_mic', responseLangRef.current)
      setVoiceState('unsupported')
      setVoiceError(m)
      announce(m, 'assertive')
      speak(m, responseLangRef.current)
      return
    }
    const session = new VoiceSession({
      create: () => new RecognitionCtor(),
      lang: () => SPEECH_LANG[commandLangRef.current],
      dedupeKey: (normalized) => `${pathRef.current}:${normalized}`,
      onStateChange: (next) => setVoiceState(next),
      onText: (transcript) => {
        session.hold('processing')
        let settled = false
        const timeoutId = window.setTimeout(() => {
          if (settled) return
          settled = true
          const msg = pageReply('command_timeout', responseLangRef.current)
          if (!speak(msg, responseLangRef.current, () => { if (session.active) session.release() })) {
            announce(msg, 'assertive')
            if (session.active) session.release()
          }
        }, 15_000)
        void runRef.current(transcript, true)
          .then(() => {
            if (settled) return
            settled = true
            window.clearTimeout(timeoutId)
          })
          .catch(() => {
            if (settled) return
            settled = true
            window.clearTimeout(timeoutId)
            const msg = pageReply('command_failed', responseLangRef.current)
            if (!speak(msg, responseLangRef.current, () => { if (session.active) session.release() })) {
              announce(msg, 'assertive')
              if (session.active) session.release()
            }
          })
      },
      interrupt: {
        enabled: getHeadphoneMode,
        accept: (transcript) => transcript.trim().split(/\s+/).length <= 4 && INTERRUPT_INTENTS.has(parseCommand(transcript).type),
        onInterrupt: (transcript) => { void runRef.current(transcript, true) },
      },
      onError: (reason) => {
        announce(say(STOP_KEY[reason], responseLangRef.current), 'assertive')
      },
      onStop: (reason) => {
        if (sessionRef.current === session) sessionRef.current = null
        setListening(false)
        if (reason === 'user') return
        const msg = say(STOP_KEY[reason], responseLangRef.current)
        // Always leave a visible, screen-reader and Braille readable message; speech alone is not enough
        // (muted audio, deaf-blind users, or a browser whose speech synthesis silently fails).
        if (reason !== 'silence') setVoiceError(msg)
        if (!speak(msg, responseLangRef.current)) announce(msg, 'assertive')
      },
    })
    sessionRef.current = session
    setListening(true)
    session.start()
    cancelSpeech()
    announce(say('listening', responseLangRef.current))
  }, [announce])

  const toggleSession = useCallback(() => {
    if (sessionRef.current?.active) stopListening()
    else startListening()
  }, [startListening, stopListening])

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.altKey && event.shiftKey && !event.ctrlKey && !event.metaKey && event.key.toLowerCase() === 'v') {
        event.preventDefault()
        toggleSession()
        return
      }
      // Escape interrupts active TTS while keeping the voice session alive and returning to listening.
      if (event.key === 'Escape' && sessionRef.current?.active) {
        cancelSpeech()
        if (sessionRef.current.isHeld) sessionRef.current.release()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [toggleSession])

  const run = useCallback(async (text: string, viaSpeech = false) => {
    const savedLang = responseLangRef.current
    const explicitLang = detectExplicitResponseLanguageRequest(text)
    const lang: VoiceLang = explicitLang ?? detectUtteranceLanguage(text, savedLang)
    const intent: Intent = parseCommand(text)
    const topicId = pathRef.current.match(/^\/topics\/(\d+)/)?.[1]
    if (
      autoAdvanceTimer.current !== null && (
        isStayHereCommand(text)
        || intent.type === 'pause_speaking'
        || intent.type === 'stop_speaking'
        || intent.type === 'pause_and_ask'
        || intent.type === 'cancel_answer'
        || intent.type === 'go_back'
      )
    ) {
      cancelAutoAdvance()
      const langStay = lang
      const stayMsg = langStay === 'hi' ? 'ठीक है, यहीं रुक रही हूँ। जब तैयार हों तो "next step" बोलें।'
        : langStay === 'mr' ? 'ठीक आहे, इथेच थांबत आहे. तयार झाल्यावर "next step" म्हणा.'
          : langStay === 'hinglish' ? 'Theek hai, yahin ruk rahe hain. Ready hone par "next step" boliye.'
            : 'Okay, staying on this step. Say "next step" when you are ready to continue.'
      if (isStayHereCommand(text)) {
        announce(stayMsg)
        lastReply.current = stayMsg
        return stayMsg
      }
    }
    let reply = ''
    const go = (to: string, label: string) => { navigate(to); reply = say('opening', lang, label) }

    const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined
    const waiting = pending.current && pending.current.expires > Date.now() && pending.current.path === pathRef.current ? pending.current : null
    if (intent.type !== 'yes' && intent.type !== 'no') pending.current = null

    switch (intent.type) {
      case 'headphone_mode': {
        setHeadphoneMode(intent.on)
        reply = say(intent.on ? 'headphone_on' : 'headphone_off', lang)
        break
      }
      case 'stop_listening': {
        const msg = say('session_ended', lang)
        stopListening()
        announce(msg)
        if (viaSpeech) speak(msg, lang)
        return msg
      }
      case 'read_page': {
        reply = readPageOverview() || say('nothing_to_repeat', lang)
        break
      }
      case 'next_heading':
      case 'previous_heading': {
        const hs = visibleHeadings()
        if (!hs.length) { reply = say('no_headings', lang); break }
        const step = intent.type === 'next_heading' ? 1 : -1
        const next = headingIdxRef.current < 0
          ? (step > 0 ? 0 : hs.length - 1)
          : Math.max(0, Math.min(headingIdxRef.current + step, hs.length - 1))
        if (next === headingIdxRef.current && headingIdxRef.current >= 0) {
          reply = say('no_headings', lang)
          break
        }
        headingIdxRef.current = next
        const el = hs[next]
        if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1')
        el.focus({ preventScroll: false })
        reply = el.textContent?.trim() || say('no_headings', lang)
        break
      }
      case 'read_options': {
        const h = handlers.current.read_options
        reply = h ? (h() || '') : say('not_here', lang, ACTION_LABEL.read_options)
        break
      }
      case 'mark_complete': {
        const h = handlers.current.mark_complete
        reply = h ? (h() || '') : say('not_here', lang, ACTION_LABEL.mark_complete)
        break
      }
      case 'logout_all': {
        if (!user) { reply = say('not_here', lang, ACTION_LABEL.logout_all); break }
        const prompt = say('confirm_logout_all', lang)
        pending.current = { action: 'logout_all', path: pathRef.current, expires: Date.now() + 60_000, prompt }
        reply = prompt
        break
      }
      case 'logout': {
        if (!user) { reply = say('not_here', lang, ACTION_LABEL.logout); break }
        const prompt = say('confirm_logout', lang)
        pending.current = { action: 'logout', path: pathRef.current, expires: Date.now() + 60_000, prompt }
        reply = prompt
        break
      }
      case 'yes': {
        pending.current = null
        if (!waiting) {
          // "Yes" right after "I heard option A…" confirms that dictated answer.
          const confirmed = handlers.current.confirm_answer?.()
          reply = confirmed && confirmed !== say('answer_nothing_pending', lang) ? confirmed : say('nothing_to_confirm', lang)
          break
        }
        if (waiting.action === 'logout' || waiting.action === 'logout_all') {
          const fn = waiting.action === 'logout_all' ? logoutAll : logout
          if (!fn) {
            reply = pageReply('signout_failed', lang)
            break
          }
          try {
            await fn()
            reply = say(waiting.action === 'logout_all' ? 'logged_out_all' : 'logged_out', lang)
            navigate('/login', { replace: true, state: null })
          } catch (e) {
            reply = e instanceof ApiError ? e.message : pageReply('signout_failed', lang)
          }
          break
        }
        const h = handlers.current[waiting.action]
        reply = h ? (h() || '') : say('not_here', lang, ACTION_LABEL[waiting.action])
        break
      }
      case 'no': {
        pending.current = null
        if (waiting) { reply = say('cancelled', lang); break }
        const discarded = handlers.current.cancel_answer?.()
        reply = discarded && discarded !== say('answer_nothing_pending', lang) ? discarded : say('nothing_to_confirm', lang)
        break
      }
      case 'stop_speaking': cancelSpeech(); sessionRef.current?.release(); announce(say('stopped', lang)); return say('stopped', lang)
      case 'pause_speaking': {
        const pausedLab = handlers.current.lab_pause?.()
        if (pauseSpeech() || (synth?.speaking && (synth.pause(), true))) {
          sessionRef.current?.release()
          const msg = pausedLab || say('paused', lang)
          announce(msg)
          return msg
        }
        // Between narrated sections nothing is speaking; tell the lesson player to stay paused.
        emitSpeech('paused')
        reply = pausedLab || (handlers.current.resume_lesson ? say('paused', lang) : say('nothing_to_repeat', lang))
        break
      }
      case 'pause_and_ask': {
        if (pauseSpeech() || (synth?.speaking && (synth.pause(), true))) {
          sessionRef.current?.release()
        } else {
          emitSpeech('paused')
        }
        reply = say('doubt_prompt', lang)
        break
      }
      case 'resume_speaking': {
        const s = sessionRef.current
        if (hasPausedSpeech()) {
          if (s?.active) s.hold('speaking')
          resumeSpeech(() => { if (s?.active) s.release() })
          return ''
        }
        if (synth?.paused) {
          if (s?.active) s.hold('speaking')
          synth.resume()
          // Release the microphone once the resumed utterance actually finishes.
          const wait = () => { if (synth.speaking) window.setTimeout(wait, 500); else if (s?.active) s.release() }
          window.setTimeout(wait, 500)
          return ''
        }
        const resumedLab = handlers.current.lab_resume?.()
        if (resumedLab) {
          reply = resumedLab
          break
        }
        const h = handlers.current.resume_lesson
        reply = h ? (h() || '') : say('nothing_to_repeat', lang)
        break
      }
      case 'dashboard': go('/', 'dashboard'); break
      case 'list_subjects': {
        try {
          const curriculum = await api.get<ClassSummary[]>('/api/curriculum')
          if (!curriculum.length) {
            reply = lang === 'hi' ? 'अभी कोई कक्षा उपलब्ध नहीं है।'
              : lang === 'mr' ? 'सध्या कोणताही वर्ग उपलब्ध नाही.'
                : lang === 'hinglish' ? 'Abhi koi class available nahi hai.'
                  : 'No classes are available yet.'
            break
          }
          reply = curriculum.map((c) => {
            const className = c.class_level === 11 ? 'Class XI' : c.class_level === 12 ? 'Class XII' : `Class ${c.class_level}`
            const subjects = c.subjects.map((subject) => {
              const name = lang === 'hi' ? subject.name_hi : subject.name
              const availability = subject.available_chapters
              return lang === 'hi' ? `${name}: ${availability} अध्याय उपलब्ध`
                : lang === 'mr' ? `${name}: ${availability} प्रकरणे उपलब्ध`
                  : lang === 'hinglish' ? `${name}: ${availability} chapters available`
                    : `${name}: ${availability} chapters available`
            }).join('; ')
            return `${className}. ${subjects}.`
          }).join(' ')
        } catch (e) {
          reply = e instanceof ApiError ? e.message : pageReply('topics_failed', lang)
        }
        break
      }
      case 'settings': go('/settings', 'settings'); break
      case 'progress': {
        try {
          const progress = await api.get<ProgressSummary>('/api/progress')
          reply = formatProgressReply(progress, lang)
        } catch (e) {
          reply = e instanceof ApiError ? e.message : pageReply('progress_failed', lang)
        }
        break
      }
      case 'start_quiz':
      case 'quiz_hint':
      case 'stop_quiz': {
        const h = handlers.current[intent.type]
        if (!h) {
          reply = intent.type === 'start_quiz'
            ? 'Open a topic and go to AI Teacher to start an interactive quiz.'
            : 'No interactive quiz is active on this page.'
          break
        }
        reply = h() || ''
        break
      }
      case 'open_exams': go('/exams', 'mock exams'); break
      case 'open_stem': {
        const qs = intent.problemType ? `?type=${encodeURIComponent(intent.problemType)}` : ''
        go(`/stem${qs}`, 'STEM Lab')
        break
      }
      case 'open_snap_to_stem': {
        go('/snap-to-stem', 'Snap-to-STEM')
        break
      }
      case 'snap_open_camera': {
        if (!pathRef.current.startsWith('/snap-to-stem')) {
          go('/snap-to-stem', 'Snap-to-STEM')
          window.setTimeout(() => {
            window.dispatchEvent(new CustomEvent(SNAP_CAMERA_EVENT, { detail: { action: 'open' } }))
          }, 180)
          reply = 'Opening Snap-to-STEM and starting guided camera.'
        } else {
          window.dispatchEvent(new CustomEvent(SNAP_CAMERA_EVENT, { detail: { action: 'open' } }))
          reply = 'Starting guided camera.'
        }
        break
      }
      case 'snap_capture_photo': {
        if (!pathRef.current.startsWith('/snap-to-stem')) {
          reply = 'The camera is not open yet. Say open camera first.'
        } else {
          window.dispatchEvent(new CustomEvent(SNAP_CAMERA_EVENT, { detail: { action: 'capture' } }))
          reply = ''
        }
        break
      }
      case 'snap_close_camera': {
        if (!pathRef.current.startsWith('/snap-to-stem')) {
          reply = 'No camera is currently open.'
        } else {
          window.dispatchEvent(new CustomEvent(SNAP_CAMERA_EVENT, { detail: { action: 'close' } }))
          reply = ''
        }
        break
      }
      case 'open_scribe_checker': {
        go('/stem#scribe-checker', 'Stepwise Math Scribe Checker')
        window.setTimeout(() => document.getElementById('scribe-heading')?.focus(), 120)
        break
      }
      case 'where_am_i': {
        const p = pathRef.current
        reply = p.startsWith('/snap-to-stem') ? 'Snap-to-STEM. Upload image or go back.'
          : p.startsWith('/stem') ? 'STEM Lab. Choose solver or check my steps.'
            : p.startsWith('/exams') ? 'Mock exams. Start or resume an exam.'
              : p.startsWith('/ask') || p.includes('/ask') ? 'AI Teacher. Ask a question or quiz me.'
                : p.startsWith('/topics/') ? 'Topic lesson. Say start lesson or practice.'
                  : p.startsWith('/chapters/') ? 'Chapter. Say topics or open topic 1.'
                    : 'Dashboard. Say open physics or snap to stem.'
        break
      }
      case 'lab_set_angle':
      case 'lab_change_angle':
      case 'lab_set_gravity':
      case 'lab_set_acceleration':
      case 'lab_double_acceleration':
      case 'lab_set_initial_velocity': {
        const setInput = (id: string, val: string) => {
          const el = document.getElementById(id) as HTMLInputElement | HTMLSelectElement | null
          if (!el) return false
          const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype
          const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set
          if (setter) setter.call(el, val)
          else el.value = val
          el.dispatchEvent(new Event('input', { bubbles: true }))
          el.dispatchEvent(new Event('change', { bubbles: true }))
          el.form?.requestSubmit()
          return true
        }
        if (intent.type === 'lab_set_angle') {
          reply = setInput('fbd-ang', String(intent.value))
            ? `Angle set to ${intent.value} degrees.`
            : 'Open the Free-Body Diagram explorer to adjust incline angle.'
        } else if (intent.type === 'lab_change_angle') {
          const el = document.getElementById('fbd-ang') as HTMLInputElement | null
          const cur = el ? Number(el.value) || 30 : 30
          const next = Math.max(0, Math.min(85, cur + (intent.direction === 'up' ? 10 : -10)))
          reply = setInput('fbd-ang', String(next))
            ? `Angle changed from ${cur} to ${next} degrees.`
            : 'Open the Free-Body Diagram explorer to adjust incline angle.'
        } else if (intent.type === 'lab_set_gravity') {
          const gVal = intent.planet === 'moon' ? '1.62' : '9.8'
          reply = setInput('fbd-g', gVal)
            ? `Gravity set to ${intent.planet} (${gVal} m/s²).`
            : 'Open the Free-Body Diagram explorer to change gravity.'
        } else if (intent.type === 'lab_set_acceleration') {
          reply = setInput('kin-a', String(intent.value))
            ? `Acceleration set to ${intent.value} metres per second squared.`
            : 'Open the Kinematics Explorer in STEM Lab to adjust acceleration.'
        } else if (intent.type === 'lab_double_acceleration') {
          const el = document.getElementById('kin-a') as HTMLInputElement | null
          const cur = el ? Number(el.value) || 2 : 2
          const next = cur * 2
          reply = setInput('kin-a', String(next))
            ? `Acceleration doubled from ${cur} to ${next} metres per second squared.`
            : 'Open the Kinematics Explorer in STEM Lab to adjust acceleration.'
        } else {
          reply = setInput('kin-u', String(intent.value))
            ? `Initial velocity set to ${intent.value} metres per second.`
            : 'Open the Kinematics Explorer in STEM Lab to adjust initial velocity.'
        }
        break
      }
      case 'create_mock_exam': {
        const qs = intent.subject ? `?subject=${encodeURIComponent(intent.subject)}` : ''
        go(`/exams${qs}`, intent.subject ? `${intent.subject} mock exam` : 'mock exam')
        reply = intent.subject
          ? `Opening mock exams for ${intent.subject}. Review the question count and duration, then create and start your exam.`
          : 'Opening mock exams. Choose your subject or chapters, question count, and duration to start.'
        break
      }
      case 'resume_mock_exam': {
        try {
          const list = await api.get<{ id: number; title: string; status: string; remaining_seconds: number }[]>('/api/exams')
          const activeExam = list.find((ex) => ex.status === 'in_progress')
          if (!activeExam) {
            go('/exams', 'mock exams')
            reply = 'You do not have an in-progress mock exam right now. Opening mock exams so you can start a new one.'
          } else {
            navigate(`/exams?examId=${activeExam.id}`)
            const mins = Math.floor(activeExam.remaining_seconds / 60)
            const secs = activeExam.remaining_seconds % 60
            reply = `Resuming ${activeExam.title}. Time remaining: ${mins} minutes and ${secs} seconds.`
          }
        } catch (e) {
          reply = e instanceof ApiError ? e.message : 'Could not load your mock exams right now.'
        }
        break
      }
      case 'exam_time_remaining': {
        try {
          const list = await api.get<{ id: number; title: string; status: string; remaining_seconds: number }[]>('/api/exams')
          const activeExam = list.find((ex) => ex.status === 'in_progress')
          if (!activeExam) {
            reply = 'You do not have an active mock exam running right now.'
          } else {
            const mins = Math.floor(activeExam.remaining_seconds / 60)
            const secs = activeExam.remaining_seconds % 60
            reply = `${activeExam.title} has ${mins} minutes and ${secs} seconds remaining.`
          }
        } catch (e) {
          reply = e instanceof ApiError ? e.message : 'Could not check remaining exam time.'
        }
        break
      }
      case 'exam_status': {
        try {
          const [list, readiness] = await Promise.all([
            api.get<{ id: number; title: string; status: string; score: number | null; total_marks: number; remaining_seconds: number }[]>('/api/exams'),
            api.get<{ status: string; readiness_percent: number | null; confidence: string; assessment_attempts: number; mock_exams_submitted: number }>('/api/exams/readiness'),
          ])
          const activeExam = list.find((ex) => ex.status === 'in_progress')
          const activePart = activeExam
            ? `Active exam: ${activeExam.title}, ${Math.floor(activeExam.remaining_seconds / 60)} minutes remaining. `
            : 'No mock exam is currently in progress. '
          const readyPart = readiness.status === 'insufficient_evidence'
            ? 'Insufficient evidence for an exam readiness estimate yet.'
            : `Exam readiness estimate: ${readiness.readiness_percent} percent (${readiness.status}, ${readiness.confidence} confidence, based on ${readiness.assessment_attempts} assessments and ${readiness.mock_exams_submitted} mock exams).`
          reply = activePart + readyPart
        } catch (e) {
          reply = e instanceof ApiError ? e.message : 'Could not check exam status right now.'
        }
        break
      }
      case 'adaptive_recommendations': {
        try {
          const summary = await api.get<AdaptiveSummary>('/api/progress/adaptive')
          reply = formatAdaptiveReply(summary, lang)
        } catch (e) {
          reply = e instanceof ApiError ? e.message : pageReply('progress_failed', lang)
        }
        break
      }
      case 'resume_last_lesson': {
        try {
          const p = await api.get<ProgressSummary>('/api/progress')
          const pool = intent.subject
            ? p.recent.filter((r) => r.subject_name.toLowerCase() === intent.subject)
            : p.recent
          const target = pool.find((r) => r.lesson_status !== 'completed') ?? pool[0]
          if (target) {
            navigate(`/topics/${target.topic_id}`)
            reply = pageReply('continue_opening', lang, target.topic_title)
          } else {
            reply = pageReply('no_lessons_started', lang)
          }
        } catch (e) {
          reply = e instanceof ApiError ? e.message : pageReply('progress_failed', lang)
        }
        break
      }
      case 'explain_graph':
      case 'graph_axes':
      case 'graph_next_point':
      case 'graph_prev_point':
      case 'graph_start_point':
      case 'graph_interval':
      case 'graph_value_at':
      case 'graph_increasing':
      case 'graph_extrema':
      case 'graph_slope':
      case 'graph_intersection':
      case 'graph_compare':
      case 'graph_simple': {
        const h = handlers.current[intent.type]
        if (!h) {
          reply = say('not_here', lang, ACTION_LABEL[intent.type])
          break
        }
        const arg = intent.type === 'graph_interval'
          ? `${intent.x1}:${intent.x2}`
          : intent.type === 'graph_value_at'
            ? String(intent.x)
            : undefined
        reply = h(arg) || ''
        break
      }
      case 'math_read_all':
      case 'math_read_current':
      case 'math_explain_current':
      case 'math_where_am_i':
      case 'math_enter_role':
      case 'math_enter_inside':
      case 'math_go_out':
      case 'math_next':
      case 'math_previous':
      case 'math_reset': {
        const h = handlers.current[intent.type]
        if (!h) {
          reply = say('not_here', lang, ACTION_LABEL[intent.type])
          break
        }
        reply = h(intent.type === 'math_enter_role' ? intent.role : undefined) || ''
        break
      }
      case 'lab_start':
      case 'lab_components':
      case 'lab_set_voltage':
      case 'lab_scale_voltage':
      case 'lab_set_resistance':
      case 'lab_scale_resistance':
      case 'lab_current':
      case 'lab_compare':
      case 'lab_explain_why':
      case 'lab_repeat':
      case 'lab_quiz': {
        const h = handlers.current[intent.type]
        if (!h) {
          reply = say('not_here', lang, ACTION_LABEL[intent.type])
          break
        }
        const arg = 'value' in intent
          ? `${intent.value}:${lang}`
          : 'factor' in intent
            ? `${intent.factor}:${lang}`
            : lang
        reply = h(arg) || ''
        break
      }
      case 'explain_simple': {
        if (!topicId) {
          reply = lang === 'hi' ? 'पहले कोई पाठ खोलिए, फिर सरल भाषा में समझाने के लिए कहिए।'
            : lang === 'hinglish' ? 'Pehle koi lesson kholiye, phir simple explanation maangiye.'
              : lang === 'mr' ? 'आधी एखादा धडा उघडा, मग सोपे स्पष्टीकरण मागा.'
              : 'Open a lesson first, then ask for a simple explanation.'
          break
        }
        const explanationLanguage = intent.language ?? user?.explanation_language ?? 'en'
        const query = new URLSearchParams({ voice_explain: '1', language: explanationLanguage, request: String(Date.now()) })
        navigate(`/topics/${topicId}/ask?${query.toString()}`)
        reply = explanationLanguage === 'hi'
          ? 'इस पाठ को सरल हिंदी में समझाने के लिए AI Teacher से पूछ रही हूँ।'
          : explanationLanguage === 'hinglish' ? 'AI Teacher se is lesson ko simple Hinglish mein samjhane ko keh rahe hain.'
            : 'Asking the AI Teacher to explain this lesson simply.'
        break
      }
      case 'set_language': {
        const h = handlers.current.set_language
        if (h) {
          reply = h(`${intent.field}:${intent.value}`) || ''
          break
        }
        if (!user) {
          reply = say('not_here', lang, ACTION_LABEL.set_language)
          break
        }
        try {
          cancelSpeech()
          const updated = await api.patch<User>('/api/auth/me', { [intent.field]: intent.value })
          setUser?.(updated)
          const replyLang = intent.field === 'voice_response_language' ? intent.value : lang
          reply = replyLang === 'hi'
            ? `${FIELD_LABEL[intent.field]} ${LANG_LABEL[intent.value]} कर दी गई है।`
            : replyLang === 'mr'
              ? `${FIELD_LABEL[intent.field]} ${LANG_LABEL[intent.value]} केली आहे.`
              : replyLang === 'hinglish'
                ? `${FIELD_LABEL[intent.field]} ${LANG_LABEL[intent.value]} set kar di hai.`
                : `${FIELD_LABEL[intent.field]} set to ${LANG_LABEL[intent.value]}.`
        } catch (e) {
          reply = e instanceof ApiError ? e.message : pageReply('language_failed', lang)
        }
        break
      }
      case 'go_back': navigate(-1); reply = pageReply('going_back', lang); break
      case 'help': reply = handlers.current.help?.() || say('help', lang); break
      case 'register': {
        if (pathRef.current === '/register' && handlers.current.submit) {
          const prompt = handlers.current.confirmation_prompt?.() || say('confirm_register', lang)
          pending.current = { action: 'submit', path: pathRef.current, expires: Date.now() + 60_000, prompt }
          reply = prompt
        } else go('/register', 'registration')
        break
      }
      case 'sign_in': {
        if (pathRef.current === '/login' && handlers.current.submit) {
          const prompt = handlers.current.confirmation_prompt?.() || say('confirm_signin', lang)
          pending.current = { action: 'submit', path: pathRef.current, expires: Date.now() + 60_000, prompt }
          reply = prompt
        } else go('/login', 'sign in')
        break
      }
      case 'focus_email': case 'focus_password': case 'focus_name': case 'focus_class': {
        const h = handlers.current[intent.type]
        reply = h ? (h() || '') : say('not_here', lang, ACTION_LABEL[intent.type])
        break
      }
      case 'use_demo': {
        if (pathRef.current !== '/login' || !handlers.current.use_demo) {
          reply = say('not_here', lang, ACTION_LABEL.use_demo)
          break
        }
        reply = handlers.current.use_demo() || ''
        break
      }
      case 'open_subject': {
        let cls = intent.classLevel
        if (!cls) {
          // Without an explicit class, open the class that actually has approved lessons for this subject.
          if (!topics.current) {
            try { topics.current = await api.get<AvailableTopic[]>('/api/available-topics') } catch { /* fall back to the student's class */ }
          }
          cls = pickSubjectClass(intent.subject, user?.class_level, topics.current)
        }
        go(`/class/${cls}/${intent.subject}`, `Class ${cls === 11 ? 'XI' : 'XII'} ${intent.subject}`)
        break
      }
      case 'list_chapters': case 'open_chapter_number': {
        const subjectMatch = pathRef.current.match(/^\/class\/(11|12)\/(physics|chemistry|biology|mathematics)$/)
        const ctxClass = pageContextRef.current.class_level
        const ctxSubject = pageContextRef.current.subject
        let activeClass = subjectMatch?.[1] ?? (ctxClass === 11 || ctxClass === 12 ? String(ctxClass) : null)
        let activeSubject = subjectMatch?.[2] ?? (ctxSubject && /^(physics|chemistry|biology|mathematics)$/.test(ctxSubject) ? ctxSubject : null)
        // Fallback to approved topic metadata so this also works after refresh/deep-link
        // before page context finishes populating on chapter/topic routes.
        const chapterRoute = pathRef.current.match(/^\/chapters\/(\d+)$/)
        const topicRoute = pathRef.current.match(/^\/topics\/(\d+)(?:\/|$)/)
        if ((!activeClass || !activeSubject) && (chapterRoute || topicRoute)) {
          try {
            if (!topics.current) topics.current = await api.get<AvailableTopic[]>('/api/available-topics')
            const chapterId = chapterRoute
              ? Number(chapterRoute[1])
              : topics.current.find((topic) => topic.id === Number(topicRoute![1]))?.chapter_id
            const contextTopic = topics.current.find((topic) => topic.chapter_id === chapterId)
            if (contextTopic) {
              activeClass = String(contextTopic.class_level)
              activeSubject = contextTopic.subject_slug
            }
          } catch (e) {
            reply = e instanceof ApiError ? e.message : pageReply('topics_failed', lang)
            break
          }
        }
        if (!activeClass || !activeSubject) {
          reply = lang === 'hi' ? 'पहले कक्षा और विषय खोलिए, फिर अध्यायों की सूची माँगिए।'
            : lang === 'mr' ? 'आधी वर्ग आणि विषय उघडा, मग प्रकरणांची यादी विचारा.'
              : lang === 'hinglish' ? 'Pehle class aur subject kholiye, phir chapters ki list maangiye.'
                : 'Open a class and subject first, then ask for the chapter list.'
          break
        }
        try {
          const curriculum = await api.get<SubjectChapters>(`/api/curriculum/${activeClass}/${activeSubject}`)
          const chapters = curriculum.chapters.filter((chapter) => chapter.availability === 'available')
          if (intent.type === 'open_chapter_number') {
            const selected = curriculum.chapters.find((chapter) => chapter.number === intent.index)
            if (!selected) {
              reply = lang === 'hi' ? `इस विषय में अध्याय ${intent.index} नहीं है।`
                : lang === 'mr' ? `या विषयात प्रकरण ${intent.index} नाही.`
                  : lang === 'hinglish' ? `Is subject mein chapter ${intent.index} nahi hai.`
                    : `There is no chapter ${intent.index} in this subject.`
            } else if (selected.availability !== 'available') {
              reply = lang === 'hi' ? `अध्याय ${intent.index} अभी SAARTHI में उपलब्ध नहीं है। कृपया उपलब्ध अध्यायों की सूची सुनिए।`
                : lang === 'mr' ? `प्रकरण ${intent.index} सध्या SAARTHI मध्ये उपलब्ध नाही. उपलब्ध प्रकरणांची यादी ऐका.`
                  : lang === 'hinglish' ? `Chapter ${intent.index} abhi SAARTHI mein available nahi hai. Available chapters ki list sun lijiye.`
                    : `Chapter ${intent.index} is not available in SAARTHI yet. Ask for the available chapter list.`
            } else {
              go(`/chapters/${selected.id}`, selected.title)
              reply = lang === 'hi' ? `अध्याय ${selected.number}: ${selected.title_hi || selected.title} खोल रही हूँ।`
                : lang === 'mr' ? `प्रकरण ${selected.number}: ${selected.title} उघडत आहे.`
                  : lang === 'hinglish' ? `Chapter ${selected.number}: ${selected.title} khol rahe hain.`
                    : `Opening chapter ${selected.number}: ${selected.title}.`
            }
            break
          }
          if (!chapters.length) {
            reply = lang === 'hi' ? 'इस विषय में अभी कोई स्वीकृत अध्याय उपलब्ध नहीं है।'
              : lang === 'mr' ? 'या विषयात सध्या मंजूर प्रकरण उपलब्ध नाही.'
                : lang === 'hinglish' ? 'Is subject mein abhi koi approved chapter available nahi hai.'
                  : 'There are no approved chapters available in this subject yet.'
            break
          }
          const titles = chapters.map((chapter) =>
            `${lang === 'hi' ? 'अध्याय' : lang === 'mr' ? 'प्रकरण' : 'Chapter'} ${chapter.number}: ${lang === 'hi' ? (chapter.title_hi || chapter.title) : chapter.title}`
          ).join(lang === 'hi' ? '। ' : '; ')
          const unavailable = curriculum.chapters.length - chapters.length
          reply = lang === 'hi'
            ? `${curriculum.subject.name_hi} में ${chapters.length} अध्याय उपलब्ध हैं: ${titles}। ${unavailable ? `${unavailable} अध्याय अभी उपलब्ध नहीं हैं। ` : ''}किसी अध्याय को खोलने के लिए उसका अध्याय नंबर बोलिए।`
            : lang === 'mr'
              ? `${curriculum.subject.name} मध्ये ${chapters.length} प्रकरणे उपलब्ध आहेत: ${titles}. ${unavailable ? `${unavailable} प्रकरणे अद्याप उपलब्ध नाहीत. ` : ''}प्रकरण उघडण्यासाठी त्याचा क्रमांक सांगा.`
              : lang === 'hinglish'
                ? `${curriculum.subject.name} mein ${chapters.length} chapters available hain: ${titles}. ${unavailable ? `${unavailable} chapters abhi available nahi hain. ` : ''}Kisi chapter ko kholne ke liye chapter number boliye.`
                : `${curriculum.subject.name}: ${chapters.length} available chapters. ${titles}. ${unavailable ? `${unavailable} chapters are not available yet. ` : ''}Say a chapter number to open it.`
        } catch (e) {
          reply = e instanceof ApiError ? e.message : pageReply('topics_failed', lang)
        }
        break
      }
      case 'list_topics': {
        if (!topics.current) {
          try {
            topics.current = await api.get<AvailableTopic[]>('/api/available-topics')
          } catch (e) {
            reply = e instanceof ApiError ? e.message : pageReply('topics_failed', lang)
            break
          }
        }
        const items = topicsForContext(pathRef.current, topicId, topics.current)
        if (!items.length) {
          reply = lang === 'hi' ? 'यहाँ अभी कोई उपलब्ध विषय नहीं है। पहले कोई विषय या अध्याय खोलिए।'
            : lang === 'hinglish' ? 'Yahan abhi koi available topic nahi hai. Pehle subject ya chapter kholiye.'
              : lang === 'mr' ? 'येथे सध्या उपलब्ध धडे नाहीत. आधी विषय किंवा प्रकरण उघडा.'
                : 'There are no available topics here. Open a subject or chapter first.'
          break
        }
        const titles = items.map((t, i) => `${i + 1}. ${lang === 'hi' ? (t.title_hi || t.title) : t.title}`).join(lang === 'hi' ? '। ' : '; ')
        const inChapter = /^\/chapters\//.test(pathRef.current) || Boolean(topicId)
        const inSubject = /^\/class\//.test(pathRef.current)
        const scope = inChapter ? (lang === 'hi' ? 'इस अध्याय में' : lang === 'hinglish' ? 'Is chapter mein' : lang === 'mr' ? 'या प्रकरणात' : 'In this chapter')
          : inSubject ? (lang === 'hi' ? 'इस विषय में' : lang === 'hinglish' ? 'Is subject mein' : lang === 'mr' ? 'या विषयात' : 'In this subject')
            : (lang === 'hi' ? 'उपलब्ध विषय' : lang === 'hinglish' ? 'Available topics' : lang === 'mr' ? 'उपलब्ध धडे' : 'Available topics')
        reply = lang === 'hi' ? `${scope} ${items.length} विषय हैं: ${titles}।`
          : lang === 'hinglish' ? `${scope} ${items.length} topics hain: ${titles}.`
            : lang === 'mr' ? `${scope} ${items.length} धडे आहेत: ${titles}.`
              : `${scope}: ${items.length} topics. ${titles}.`
        break
      }
      case 'open_topic_number': {
        if (!topics.current) {
          try {
            topics.current = await api.get<AvailableTopic[]>('/api/available-topics')
          } catch (e) {
            reply = e instanceof ApiError ? e.message : pageReply('topics_failed', lang)
            break
          }
        }
        const items = topicsForContext(pathRef.current, topicId, topics.current)
        const selected = items[intent.index - 1]
        if (selected) go(`/topics/${selected.id}`, selected.title)
        else reply = lang === 'hi' ? `यहाँ केवल ${items.length} उपलब्ध विषय हैं। विषयों की सूची सुनने के लिए विषय बताओ कहिए।`
          : lang === 'hinglish' ? `Yahan sirf ${items.length} available topics hain. List sunne ke liye topics batao boliye.`
            : lang === 'mr' ? `येथे फक्त ${items.length} उपलब्ध धडे आहेत. यादी ऐकण्यासाठी धडे सांगा असे म्हणा.`
              : `There are only ${items.length} available topics here. Say list topics to hear them.`
        break
      }
      case 'open_topic': {
        // Let an active Scientific Diagram Explorer handle commands like "diagram kholo" / "open diagram"
        // before falling back to topic lookup (unrelated open_topic queries return null and proceed normally).
        const activeDiagram = diagramHandlerRef.current
        if (activeDiagram) {
          const diagramReply = activeDiagram(text)
          if (diagramReply !== null) {
            reply = diagramReply
            break
          }
        }
        if (!topics.current) {
          try {
            topics.current = await api.get<AvailableTopic[]>('/api/available-topics')
          } catch (e) {
            reply = e instanceof ApiError ? e.message : pageReply('topics_failed', lang)
            break
          }
        }
        const found = matchTopics(intent.query, topics.current)
        if (found.length === 1) go(`/topics/${found[0].id}`, found[0].title)
        else if (found.length > 1) reply = say('ambiguous_topic', lang, found.map((f) => f.title).join(', '))
        else {
          // Fall back to matching visible links inside <main> (e.g. "Chapter 2: Motion in a Straight Line")
          // using normalised word matching so filler words stripped by parseCommand (like "a") do not break matches.
          const queryWords = normalise(intent.query).split(' ').filter((w) => w.length > 0)
          const links = [...document.querySelectorAll<HTMLAnchorElement>('main a[href]')].filter((l) => {
            if (l.closest('[aria-hidden="true"]') || l.closest('nav[aria-label="Breadcrumb"]')) return false
            const words = new Set(normalise(l.textContent ?? '').split(' '))
            return queryWords.length > 0 && queryWords.every((w) => words.has(w))
          })
          if (links.length === 1) {
            links[0].click()
            reply = say('opening', lang, links[0].textContent!.trim())
          } else if (links.length > 1) {
            reply = say('ambiguous_topic', lang, links.map((l) => l.textContent!.trim()).slice(0, 4).join(', '))
          } else {
            reply = say('topic_not_found', lang, intent.query)
          }
        }
        break
      }
      case 'practice': case 'assessment': case 'ask_teacher': case 'formats': {
        const seg = intent.type === 'practice' ? 'practice' : intent.type === 'assessment' ? 'assessment' : intent.type === 'formats' ? 'formats' : 'ask'
        const label = intent.type === 'practice' ? 'practice' : intent.type === 'assessment' ? 'assessment' : intent.type === 'formats' ? 'Braille and tactile formats' : 'AI Teacher'
        if (topicId) go(`/topics/${topicId}/${seg}`, label)
        else if (seg === 'ask') go('/ask', label)
        else reply = say('not_here', lang, label) + (lang === 'en' ? ' Open a topic first.' : lang === 'hi' ? ' पहले कोई टॉपिक खोलिए।' : lang === 'mr' ? ' प्रथम एक धडा उघडा.' : ' Pehle koi topic kholiye.')
        break
      }
      case 'submit': {
        // Submission is consequential: always ask for confirmation first.
        if (!handlers.current.submit) { reply = say('not_here', lang, ACTION_LABEL.submit); break }
        const prompt = handlers.current.confirmation_prompt?.() || say('confirm_submit', lang)
        pending.current = { action: 'submit', path: pathRef.current, expires: Date.now() + 60_000, prompt }
        reply = prompt
        break
      }
      case 'repeat': {
        if (activeStemRef.current) {
          const normR = normalise(text)
          const stState = activeStemRef.current
          const ordR = normR.match(/\b(?:step\s+(\d+)|(first|second|third|fourth|fifth)\s+step)\b/)
          if (ordR && stState.solution.steps.length > 0) {
            const wordMap: Record<string, number> = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5 }
            const num = ordR[1] ? Number(ordR[1]) : wordMap[ordR[2]]
            const st = stState.solution.steps[num - 1]
            if (st) {
              stState.stepIndex = num - 1
              reply = `Step ${st.index} of ${stState.solution.steps.length}: ${st.label}. ${st.expression}. ${st.explanation}`
              break
            }
          }
        }
        const h = handlers.current.repeat
        reply = h ? (h() || '') : lastReply.current || say('nothing_to_repeat', lang)
        break
      }
      case 'next_question': case 'previous_question': case 'check_answer':
      case 'next_topic': case 'previous_topic': {
        const h = handlers.current[intent.type]
        reply = h ? (h() || '') : say('not_here', lang, ACTION_LABEL[intent.type])
        break
      }
      case 'select_option':
      case 'dictate_answer':
      case 'confirm_answer':
      case 'correct_answer':
      case 'cancel_answer':
      case 'edit_answer':
      case 'dictate_question':
      case 'send_question':
      case 'start_lesson':
      case 'resume_lesson':
      case 'next_section':
      case 'previous_section': {
        const h = handlers.current[intent.type]
        if (h) reply = h(
          'option' in intent ? intent.option
            : 'answer' in intent ? intent.answer
              : 'question' in intent ? intent.question : undefined,
        ) || ''
        else if (intent.type === 'select_option' || intent.type === 'dictate_answer') {
          const detail = intent.type === 'select_option' ? { option: intent.option } : { answer: intent.answer }
          window.dispatchEvent(new CustomEvent('saarthi:voice-answer', { detail }))
          reply = intent.type === 'select_option' ? pageReply('selected_option', lang, intent.option) : pageReply('answer_entered_plain', lang)
        }         else if (intent.type === 'send_question') reply = say('not_here', lang, ACTION_LABEL.send_question)
        else if (intent.type === 'dictate_question') reply = say('not_here', lang, ACTION_LABEL.dictate_question)
        else reply = say('not_here', lang, ACTION_LABEL[intent.type])
        break
      }
      default: {
        // Priority 2: page-specific handler (e.g. AskTeacherPage dictates free-form questions directly).
        // Never capture explicit task/execution control phrases as dictated AI Teacher questions.
        const normControl = text.trim().toLowerCase().replace(/[.!?।,]+$/g, '')
        const isTaskControl = /^(?:what has been completed|what is remaining|execution status|plan status|kya complete hua|kya bacha hai|retry the failed step|retry failed step|start that plan|run next execution step|failed step retry karo|what were we doing|what was i doing|hum kya kar rahe the|kya padh rahe the|active task|current plan|previous task|cancel that task|cancel my task|cancel the plan|cancel previous task|stop the plan|task cancel karo|yojana radd karo|plan cancel karo|continue my previous task|resume my previous task|resume my task|continue previous plan|continue that task|pichla task continue karo|pichhla task continue karo|pause my task|pause that task|pause the plan|pause plan|pause task|task roko|plan roko|yojana roko)$/.test(normControl)
        const captureQuestion = handlers.current.dictate_question
        if (intent.type === 'unknown' && captureQuestion && !isTaskControl) {
          reply = captureQuestion(text) || say('question_captured', lang)
          break
        }
        // Priority 2.5: active Scientific Diagram Explorer commands (only when an eligible diagram is mounted).
        const diagramHandler = diagramHandlerRef.current
        if (intent.type === 'unknown' && diagramHandler) {
          const diagramReply = diagramHandler(text)
          if (diagramReply !== null) {
            reply = diagramReply
            break
          }
        }
        // Priority 2.7: follow-up commands on the active in-conversation STEM solution (no navigation required).
        if (intent.type === 'unknown' && activeStemRef.current) {
          const lowerStem = normalise(text)
          const stState = activeStemRef.current
          const steps = stState.solution.steps
          const speakStepAt = (idx: number) => {
            const st = steps[idx]
            if (!st) return 'No step available at that index.'
            stState.stepIndex = idx
            return `Step ${st.index} of ${steps.length}: ${st.label}. ${st.expression}. ${st.explanation}`
          }
          const ordinalMatch = lowerStem.match(/\b(?:step\s+(\d+)|(first|second|third|fourth|fifth)\s+step)\b/)
          if (ordinalMatch && steps.length > 0) {
            const wordMap: Record<string, number> = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5 }
            const num = ordinalMatch[1] ? Number(ordinalMatch[1]) : wordMap[ordinalMatch[2]]
            if (num >= 1 && num <= steps.length) {
              reply = speakStepAt(num - 1)
              break
            }
          }
          if (lowerStem.includes('next step') || lowerStem.includes('agla step')) {
            reply = stState.stepIndex < steps.length - 1
              ? speakStepAt(stState.stepIndex + 1)
              : `That was the last step. Final answer: ${stState.solution.answer}.`
            break
          }
          if (lowerStem.includes('previous step') || lowerStem.includes('pichla step')) {
            reply = stState.stepIndex > 0
              ? speakStepAt(stState.stepIndex - 1)
              : speakStepAt(0)
            break
          }
          if (lowerStem.includes('repeat step') || lowerStem.includes('same step')) {
            reply = speakStepAt(stState.stepIndex)
            break
          }
          if (lowerStem.includes('why') && (lowerStem.includes('formula') || lowerStem.includes('method') || lowerStem.includes('this'))) {
            const q = `Explain why the formula or method works for this verified ${stState.solution.subject} solution without changing the answer (${stState.solution.answer}): ${stState.solution.spoken_summary}`
            navigate(`/ask?${new URLSearchParams({ voice_q: q, request: String(Date.now()) }).toString()}`)
            reply = 'Asking the AI Teacher to explain why this formula works while keeping the verified answer.'
            break
          }
        }
        // Priority 3: multi-step learning workflow & restored-context commands (no LLM required).
        const normTask = text.trim().toLowerCase().replace(/[.!?।,]+$/g, '')
        // Execution orchestrator status & retry commands (backed by /api/agent/executions/*).
        if (user && /^(?:what has been completed|what is remaining|execution status|plan status|kya complete hua|kya bacha hai)$/.test(normTask)) {
          try {
            const latest = await api.get<{
              id: number
              status: string
              completed_count: number
              remaining_count: number
              steps: { tool: string; status: string }[]
            } | null>('/api/agent/executions/latest')
            if (!latest) {
              reply = 'There is no active execution plan.'
            } else {
              const done = latest.steps.filter((s) => s.status === 'completed').map((s) => s.tool).join(', ') || 'none'
              const left = latest.steps.filter((s) => s.status !== 'completed' && s.status !== 'cancelled').map((s) => `${s.tool} (${s.status})`).join(', ') || 'none'
              reply = `Completed (${latest.completed_count}): ${done}. Remaining (${latest.remaining_count}): ${left}.`
            }
          } catch {
            reply = 'Could not check execution status right now.'
          }
          break
        }
        if (user && /^(?:retry the failed step|retry failed step|start that plan|run next execution step|failed step retry karo)$/.test(normTask)) {
          try {
            const latest = await api.get<{ id: number; status: string } | null>('/api/agent/executions/latest')
            if (!latest) {
              reply = 'There is no execution plan to run.'
            } else {
              const updated = await api.post<{
                id: number
                status: string
                completed_count: number
                remaining_count: number
                steps: { tool: string; status: string; result?: { route?: string } | null; error?: string | null }[]
              }>(`/api/agent/executions/${latest.id}/step`)
              const lastDone = [...updated.steps].reverse().find((s) => s.status === 'completed')
              const failed = updated.steps.find((s) => s.status === 'failed')
              if (failed) {
                reply = `Step ${failed.tool} failed: ${failed.error ?? 'error'}. ${updated.completed_count} completed, ${updated.remaining_count} remaining.`
              } else if (lastDone?.result?.route) {
                navigate(lastDone.result.route)
                reply = `Executed ${lastDone.tool} (${updated.completed_count} completed, ${updated.remaining_count} remaining).`
              } else {
                reply = `Execution status: ${updated.status} (${updated.completed_count} completed, ${updated.remaining_count} remaining).`
              }
            }
          } catch {
            reply = 'Could not execute the next step right now.'
          }
          break
        }
        if (user && /^(?:what were we doing|what was i doing|hum kya kar rahe the|kya padh rahe the|active task|current plan|previous task)$/.test(normTask)) {
          const wf = getActiveWorkflow()
          const rc = restoredAgentContextRef.current
          if (wf) {
            reply = describeWorkflowStep(wf.steps[wf.currentIndex], wf.currentIndex, wf.steps.length, wf.topicTitle, lang)
          } else if (rc && rc.topic_id) {
            reply = lang === 'hinglish'
              ? `Pichhla task: topic ${rc.topic_id}${rc.last_result_summary ? ` (${rc.last_result_summary})` : ''}. Continue karne ke liye "continue my previous task" boliye.`
              : `Previous task: topic ${rc.topic_id}${rc.last_result_summary ? ` (${rc.last_result_summary})` : ''}. Say "continue my previous task" to resume.`
          } else {
            reply = lang === 'hinglish'
              ? 'Koi active pichhla task nahi mila.'
              : 'There is no active previous task.'
          }
          break
        }
        if (user && /^(?:cancel that task|cancel my task|cancel the plan|cancel previous task|stop the plan|task cancel karo|yojana radd karo|plan cancel karo)$/.test(normTask)) {
          cancelAutoAdvance()
          reply = cancelWorkflowWithSummary(lang)
          restoredAgentContextRef.current = null
          void api.delete('/api/agent/context').catch(() => {})
          break
        }
        if (user && isPauseWorkflowCommand(text)) {
          cancelAutoAdvance()
          const paused = pauseWorkflow()
          if (paused) {
            void api.put('/api/agent/context', {
              topic_id: paused.topicId,
              pending_plan: paused.steps,
              plan_index: paused.currentIndex,
              last_result_summary: `Paused at step ${paused.currentIndex + 1} of ${paused.steps.length}`,
            }).catch(() => {})
            reply = lang === 'hinglish'
              ? `Task pause kar diya gaya (step ${paused.currentIndex + 1}/${paused.steps.length}). Continue karne ke liye "continue my previous task" boliye.`
              : `Paused your task at step ${paused.currentIndex + 1} of ${paused.steps.length}. Say "continue my previous task" to resume.`
          } else {
            reply = lang === 'hinglish' ? 'Pause karne ke liye koi active task nahi hai.' : 'There is no active task to pause.'
          }
          break
        }
        if (user && /^(?:continue my previous task|resume my previous task|resume my task|continue previous plan|continue that task|pichla task continue karo|pichhla task continue karo)$/.test(normTask)) {
          const wf = resumePausedWorkflow() ?? getActiveWorkflow()
          const rc = restoredAgentContextRef.current
          if (wf) {
            navigate(workflowRoute(wf.steps[wf.currentIndex], wf.topicId))
            reply = describeWorkflowStep(wf.steps[wf.currentIndex], wf.currentIndex, wf.steps.length, wf.topicTitle, lang)
          } else if (rc && rc.topic_id) {
            navigate(`/topics/${rc.topic_id}`)
            reply = lang === 'hinglish'
              ? `Pichhla topic ${rc.topic_id} khol rahe hain.`
              : `Resuming topic ${rc.topic_id}.`
          } else {
            reply = lang === 'hinglish'
              ? 'Koi pichhla task resume karne ke liye nahi hai.'
              : 'There is no previous task to resume.'
          }
          break
        }
        if (intent.type === 'unknown' && user && isAdvanceWorkflowCommand(text)) {
          const next = advanceWorkflow()
          if (next) {
            navigate(workflowRoute(next.step, next.workflow.topicId))
            reply = describeWorkflowStep(
              next.step,
              next.workflow.currentIndex,
              next.workflow.steps.length,
              next.workflow.topicTitle,
              lang,
            )
          } else {
            reply = lang === 'hi' ? 'कोई सक्रिय सीखने का चरण नहीं बचा है।'
              : lang === 'mr' ? 'कोणताही सक्रिय शिकण्याचा टप्पा शिल्लक नाही.'
                : lang === 'hinglish' ? 'Koi active workflow step nahi bacha hai.'
                  : 'There is no active workflow step to continue.'
          }
          break
        }
        const detectedSteps = intent.type === 'unknown' && user ? detectWorkflowSteps(text) : []
        const activeTopicId = topicId ? Number(topicId) : pageContextRef.current.topic_id
        if (detectedSteps.length >= 2 && activeTopicId) {
          const title = pageContextRef.current.topic_title ?? 'lesson'
          const wf = startWorkflow(activeTopicId, title, detectedSteps)
          if (wf) {
            navigate(workflowRoute(wf.steps[0], wf.topicId))
            reply = describeWorkflowStep(wf.steps[0], 0, wf.steps.length, wf.topicTitle, lang)
            break
          }
        }
        // Priority 4: context-aware backend Agent for unresolved natural-language requests.
        if (intent.type === 'unknown' && user) {
          const dedupeKey = `${pathRef.current}::${normalise(text)}`
          const nowMs = Date.now()
          if (agentInFlightRef.current && agentInFlightRef.current.key === dedupeKey && nowMs - agentInFlightRef.current.at < 1200) {
            return ''
          }
          agentInFlightRef.current = { key: dedupeKey, at: nowMs }
          const controller = new AbortController()
          const timer = window.setTimeout(() => controller.abort(), 10_000)
          try {
            const agent = await api.post<{
              action: string
              topic_id: number | null
              topic_title: string | null
              subject: string | null
              class_level: number | null
              question: string | null
              reply: string
              plan?: string[]
              stem_params?: Record<string, unknown> | null
            }>('/api/agent/command', {
              text: text.trim().slice(0, 300),
              current_path: pathRef.current,
              response_language: lang,
              context: sanitizePageContext({
                ...pageContextRef.current,
                ...(topicId ? { topic_id: Number(topicId) } : {}),
              }),
              history: getConversationHistory(),
            }, { signal: controller.signal })
            if (Array.isArray(agent.plan) && agent.plan.length >= 2 && agent.topic_id) {
              const wf = startWorkflow(agent.topic_id, agent.topic_title ?? 'lesson', agent.plan)
              if (wf) {
                navigate(workflowRoute(wf.steps[0], wf.topicId))
                reply = describeWorkflowStep(wf.steps[0], 0, wf.steps.length, wf.topicTitle, lang)
                break
              }
            }
            if (agent.action === 'open_topic' && agent.topic_id) {
              navigate(`/topics/${agent.topic_id}`)
              reply = agent.reply || say('opening', lang, agent.topic_title ?? 'lesson')
              break
            }
            if (agent.action === 'open_practice' && agent.topic_id) {
              navigate(`/topics/${agent.topic_id}/practice`)
              reply = agent.reply || say('opening', lang, 'practice')
              break
            }
            if (agent.action === 'open_assessment' && agent.topic_id) {
              navigate(`/topics/${agent.topic_id}/assessment`)
              reply = agent.reply || say('opening', lang, 'assessment')
              break
            }
            if (agent.action === 'open_formats' && agent.topic_id) {
              navigate(`/topics/${agent.topic_id}/formats`)
              reply = agent.reply || say('opening', lang, 'Braille and tactile formats')
              break
            }
            if (agent.action === 'open_subject' && agent.subject) {
              const cls = agent.class_level ?? (user.class_level === 12 ? 12 : 11)
              navigate(`/class/${cls}/${agent.subject}`)
              reply = agent.reply || say('opening', lang, `Class ${cls === 11 ? 'XI' : 'XII'} ${agent.subject}`)
              break
            }
            if (agent.action === 'ask_teacher') {
              const q = (agent.question || text).trim().slice(0, 500)
              const targetTopicId = agent.topic_id ?? (topicId ? Number(topicId) : null)
              const target = targetTopicId ? `/topics/${targetTopicId}/ask` : '/ask'
              const qs = new URLSearchParams({ voice_q: q, request: String(Date.now()) })
              navigate(`${target}?${qs.toString()}`)
              reply = agent.reply || 'Asking the AI Teacher.'
              break
            }
            if (agent.action === 'dashboard') { navigate('/'); reply = agent.reply || say('opening', lang, 'dashboard'); break }
            if (agent.action === 'settings') { navigate('/settings'); reply = agent.reply || say('opening', lang, 'settings'); break }
            if (agent.action === 'go_back') { navigate(-1); reply = agent.reply || pageReply('going_back', lang); break }
            if (agent.action === 'help') { reply = handlers.current.help?.() || agent.reply || say('help', lang); break }
            if (agent.action === 'stop_speaking') {
              cancelSpeech()
              sessionRef.current?.release()
              const msg = agent.reply || say('stopped', lang)
              announce(msg)
              return msg
            }
            if (agent.action === 'pause_speaking') {
              if (pauseSpeech() || (synth?.speaking && (synth.pause(), true))) {
                sessionRef.current?.release()
              } else {
                emitSpeech('paused')
              }
              reply = agent.reply || say('paused', lang)
              break
            }
            if (agent.action === 'resume_speaking') {
              if (hasPausedSpeech()) {
                if (sessionRef.current?.active) sessionRef.current.hold('speaking')
                resumeSpeech(() => { if (sessionRef.current?.active) sessionRef.current.release() })
                return ''
              }
              const h = handlers.current.resume_lesson
              reply = h ? (h() || agent.reply || '') : (agent.reply || say('nothing_to_repeat', lang))
              break
            }
            if (
              agent.action === 'start_lesson'
              || agent.action === 'resume_lesson'
              || agent.action === 'next_section'
              || agent.action === 'previous_section'
              || agent.action === 'mark_complete'
              || agent.action === 'next_question'
              || agent.action === 'previous_question'
              || agent.action === 'read_options'
            ) {
              const h = handlers.current[agent.action]
              reply = h ? (h() || agent.reply || '') : (agent.reply || say('not_here', lang, ACTION_LABEL[agent.action]))
              break
            }
            if (agent.action === 'read_question' || agent.action === 'repeat') {
              const h = handlers.current.repeat
              reply = h ? (h() || agent.reply || '') : (lastReply.current || agent.reply || say('nothing_to_repeat', lang))
              break
            }
            if (agent.action === 'progress') {
              const p = await api.get<ProgressSummary>('/api/progress')
              const summary = formatProgressReply(p, lang)
              reply = agent.reply ? `${agent.reply} ${summary}` : summary
              break
            }
            if (agent.action === 'open_exams') {
              navigate('/exams')
              reply = agent.reply || say('opening', lang, 'mock exams')
              break
            }
            if (agent.action === 'open_stem') {
              navigate('/stem')
              reply = agent.reply || say('opening', lang, 'STEM Lab')
              break
            }
            if (agent.action === 'stem_resume') {
              try {
                const latest = await api.get<{
                  interaction_id: number
                  subject: string
                  problem_type: string
                  answer: string
                  unit: string | null
                  spoken_summary: string
                  steps: { index: number; label: string; expression: string; explanation: string }[]
                  step_index: number
                }>('/api/stem/latest')
                activeStemRef.current = { solution: latest, stepIndex: latest.step_index ?? 0 }
                reply = `Resuming your previous ${latest.subject} problem. ${latest.spoken_summary}`
              } catch (e) {
                reply = e instanceof ApiError && e.status === 404
                  ? 'You do not have a previous STEM problem saved yet.'
                  : 'Could not load your previous STEM problem right now.'
              }
              break
            }
            if (agent.action === 'stem_history') {
              try {
                const items = await api.get<{ subject: string; answer: string; event_type: string }[]>('/api/stem/history?limit=5')
                reply = items.length === 0
                  ? 'You have not solved any STEM problems yet.'
                  : `Your last ${items.length} STEM problem(s): ` + items.map((it, i) => `${i + 1}. ${it.subject}: ${it.answer} (${it.event_type})`).join('; ') + '.'
              } catch {
                reply = 'Could not load your STEM history right now.'
              }
              break
            }
            if (agent.action === 'stem_solve' && agent.stem_params) {
              try {
                const sol = await api.post<{
                  subject: string
                  problem_type: string
                  answer: string
                  unit: string | null
                  spoken_summary: string
                  steps: { index: number; label: string; expression: string; explanation: string }[]
                }>('/api/stem/solve', agent.stem_params)
                activeStemRef.current = { solution: sol, stepIndex: 0 }
                const cue = sol.steps.length > 0 ? ' Say next step or repeat step 2 to hear individual steps.' : ''
                reply = `${sol.spoken_summary}${cue}`
              } catch (e) {
                reply = e instanceof ApiError ? e.message : 'Could not solve that STEM problem with the provided values.'
              }
              break
            }
            if (agent.action === 'create_mock_exam') {
              const qs = agent.subject ? `?subject=${encodeURIComponent(agent.subject)}` : ''
              navigate(`/exams${qs}`)
              reply = agent.reply || (agent.subject
                ? `Opening mock exams for ${agent.subject}.`
                : 'Opening mock exams. Choose your subject and chapters to start.')
              break
            }
            if (agent.action === 'resume_mock_exam') {
              const list = await api.get<{ id: number; title: string; status: string; remaining_seconds: number }[]>('/api/exams')
              const activeExam = list.find((ex) => ex.status === 'in_progress')
              if (!activeExam) {
                navigate('/exams')
                reply = 'No in-progress mock exam found. Opening mock exams so you can start one.'
              } else {
                navigate(`/exams?examId=${activeExam.id}`)
                reply = agent.reply || `Resuming ${activeExam.title}.`
              }
              break
            }
            if (agent.action === 'exam_time_remaining') {
              const list = await api.get<{ id: number; title: string; status: string; remaining_seconds: number }[]>('/api/exams')
              const activeExam = list.find((ex) => ex.status === 'in_progress')
              if (!activeExam) {
                reply = 'You do not have an active mock exam running right now.'
              } else {
                const mins = Math.floor(activeExam.remaining_seconds / 60)
                const secs = activeExam.remaining_seconds % 60
                reply = `${activeExam.title} has ${mins} minutes and ${secs} seconds remaining.`
              }
              break
            }
            if (agent.action === 'exam_status') {
              const readiness = await api.get<{ status: string; readiness_percent: number | null; confidence: string }>('/api/exams/readiness')
              reply = readiness.status === 'insufficient_evidence'
                ? 'Insufficient evidence for an exam readiness estimate yet.'
                : `Exam readiness estimate: ${readiness.readiness_percent} percent (${readiness.status}, ${readiness.confidence} confidence).`
              break
            }
            if (agent.action === 'adaptive_recommendations') {
              const a = await api.get<AdaptiveSummary>('/api/progress/adaptive')
              const summary = formatAdaptiveReply(a, lang)
              reply = agent.reply ? `${agent.reply} ${summary}` : summary
              break
            }
            if (agent.action === 'resume_last_lesson') {
              const p = await api.get<ProgressSummary>('/api/progress')
              const pool = agent.subject
                ? p.recent.filter((r) => r.subject_name.toLowerCase() === agent.subject)
                : p.recent
              const target = pool.find((r) => r.lesson_status !== 'completed') ?? pool[0]
              if (target) {
                navigate(`/topics/${target.topic_id}`)
                reply = agent.reply || pageReply('continue_opening', lang, target.topic_title)
              } else {
                reply = pageReply('no_lessons_started', lang)
              }
              break
            }
            if (
              agent.action === 'explain_graph' || agent.action === 'graph_axes'
              || agent.action === 'graph_next_point' || agent.action === 'graph_prev_point'
              || agent.action === 'graph_extrema' || agent.action === 'graph_slope'
              || agent.action === 'graph_intersection' || agent.action === 'graph_compare'
              || agent.action === 'graph_simple'
              || agent.action === 'math_read_all' || agent.action === 'math_explain_current'
              || agent.action === 'math_enter_inside' || agent.action === 'math_go_out'
              || agent.action === 'math_next' || agent.action === 'math_previous'
              || agent.action === 'math_where_am_i' || agent.action === 'math_reset'
            ) {
              const h = handlers.current[agent.action as PageAction]
              reply = h ? (h() || agent.reply || '') : say('not_here', lang, ACTION_LABEL[agent.action as PageAction])
              break
            }
            if (agent.action === 'unknown' && agent.reply?.trim()) {
              reply = agent.reply.trim().slice(0, 200)
              break
            }
          } catch {
            if (controller.signal.aborted) {
              reply = lang === 'hi'
                ? 'सहायक से उत्तर आने में समय लगा। कृपया दोबारा कोशिश करें या मदद कहें।'
                : lang === 'mr'
                  ? 'सहाय्यकाकडून उत्तर येण्यास वेळ लागला. कृपया पुन्हा प्रयत्न करा किंवा मदत म्हणा.'
                  : lang === 'hinglish'
                    ? 'Assistant ka reply aane mein zyada time laga. Please dobara try karein ya help boliye.'
                    : 'The assistant took too long to respond. Please try again or say help.'
              break
            }
            /* Fall back to standard not_understood message if the agent is offline or unavailable. */
          } finally {
            window.clearTimeout(timer)
            if (agentInFlightRef.current?.key === dedupeKey) agentInFlightRef.current = null
          }
          // Natural educational questions route straight to AI Teacher even if the agent classifier is offline,
          // but bare interrogatives without academic/lesson context must fall through to not_understood.
          const hasExplicitTeachingVerb = /\b(?:explain|define|derive|difference between|compare|give (?:me )?(?:an|another) example|samjhao|samjha|udaharan)\b|समझाओ|समझा|उदाहरण|अंतर/i.test(text)
          const hasQuestionCue = /\?|\b(?:what|why|how|when|where|easy|simple|batao|kya|kyu|kyun|kaise)\b|क्या|क्यों|कैसे/i.test(text)
          const hasStudyContext = /\b(?:this|that|it|these|those|topic|lesson|chapter|concept|formula|equation|graph|slope|tangent|derivative|integral|matrix|matrices|vector|limit|continuity|circle|parabola|ellipse|hyperbola|plane|law|unit|value|question|answer|problem|numerical|derivation|theorem|example|sawal|physics|chemistry|biology|math|maths|mathematics|force|velocity|acceleration|speed|motion|displacement|distance|mass|energy|work|power|momentum|friction|torque|gravity|gravitation|pendulum|projectile|current|voltage|resistance|circuit|charge|field|wave|optic|lens|mirror|atom|nucleus|quantum|reaction|rate|order|half[- ]life|kinetics|equilibrium|acid|base|molecule|bond|element|carbon|solution|molar|cell|dna|rna|gene|allele|population|growth|species|ecology|heart|enzyme|protein|hormone|plant|angle|radius|area|volume|newton|joule|watt|ohm|volt|ampere|mole|litre|metre|meter|hertz|ye|yeh|iska|iski|isme)\b/i.test(text)
          const activeTerms = [
            pageContextRef.current.topic_title,
            pageContextRef.current.chapter_title,
            pageContextRef.current.subject,
          ]
            .filter((s): s is string => Boolean(s))
            .join(' ')
            .toLowerCase()
            .split(/[^a-z0-9]+/)
            .filter((w) => w.length >= 4)
          const textLower = text.toLowerCase()
          const mentionsActiveLesson = activeTerms.some((term) => textLower.includes(term))
          const isEducationalQuestion = hasExplicitTeachingVerb || (hasQuestionCue && (hasStudyContext || mentionsActiveLesson))
          if (isEducationalQuestion) {
            const q = text.trim().slice(0, 500)
            const targetTopicId = topicId ? Number(topicId) : (pageContextRef.current.topic_id ?? null)
            const target = targetTopicId ? `/topics/${targetTopicId}/ask` : '/ask'
            const qs = new URLSearchParams({ voice_q: q, request: String(Date.now()) })
            navigate(`${target}?${qs.toString()}`)
            reply = lang === 'hi'
              ? 'मैं आपका सवाल AI Teacher से पूछ रही हूँ।'
              : lang === 'mr'
                ? 'मी तुमचा प्रश्न AI Teacher ला विचारत आहे.'
                : lang === 'hinglish'
                  ? 'Main aapka sawal AI Teacher se pooch rahi hoon.'
                  : 'Let me ask the AI Teacher about that.'
            break
          }
        }
        reply = say('not_understood', lang)
      }
    }
    const isAuthPage = pathRef.current === '/login' || pathRef.current === '/register'
    if (!isAuthPage && reply) {
      recordConversationTurn('user', text)
      recordConversationTurn('assistant', reply)
    }
    const s = sessionRef.current
    if (reply) {
      lastReply.current = reply
      // Spoken commands get a spoken reply; typed commands rely on the live region (and the user's screen reader).
      if (viaSpeech) {
        if (s?.active) {
          s.noteSpoken(reply)
          s.hold('speaking', true)
        }
        if (!speak(reply, lang, () => { if (s?.active) s.release() })) {
          announce(reply)
          if (s?.active) s.release()
        }
      } else {
        announce(reply)
        if (s?.active) s.release()
      }
    } else if (s?.active) {
      s.release()
    }
    return reply
  }, [navigate, announce, user, setUser, logout, logoutAll, stopListening])
  useEffect(() => { runRef.current = run }, [run])

  useEffect(() => stopListening, [stopListening])
  useEffect(() => {
    const prev = previousUser.current
    const accountSwitched = Boolean(prev && user && prev.id !== user.id)
    if ((prev && !user) || accountSwitched) {
      // Clear temporary conversation context on sign-out or account switch so context never leaks between students.
      contextReqIdRef.current += 1
      restoredContextUserIdRef.current = null
      restoredAgentContextRef.current = null
      cancelAutoAdvance()
      clearConversationHistory()
      clearWorkflow()
      diagramHandlerRef.current = null
      activeStemRef.current = null
      pageContextRef.current = {}
      if (!user) {
        // Close the microphone on sign-out but let the "You are signed out" reply finish speaking.
        const s = sessionRef.current
        sessionRef.current = null
        if (s?.active) s.stop('user')
        setListening(false)
        setVoiceState('stopped')
      }
    }
    previousUser.current = user
  }, [cancelAutoAdvance, stopListening, user])

  // Automatically restore persisted backend agent context ONCE per authenticated online student session.
  // Never auto-navigates or auto-executes pending actions on mount.
  useEffect(() => {
    if (!user?.id || auth.loading) return
    if (typeof navigator !== 'undefined' && !navigator.onLine) return
    if (restoredContextUserIdRef.current === user.id) return
    restoredContextUserIdRef.current = user.id
    const uid = user.id
    const reqId = ++contextReqIdRef.current
    void api.get<{
      subject?: string | null
      topic_id?: number | null
      last_action?: string | null
      last_result_summary?: string | null
      pending_plan?: string[]
      plan_index?: number
      expired?: boolean
    }>('/api/agent/context').then((res) => {
      // Guard against late responses from a previous account or unmounted/signed-out state.
      if (reqId !== contextReqIdRef.current || previousUser.current?.id !== uid) return
      if (!res || res.expired) return
      if (!res.topic_id && !(Array.isArray(res.pending_plan) && res.pending_plan.length >= 2)) return
      restoredAgentContextRef.current = res
      if (res.topic_id && !pageContextRef.current.topic_id) {
        pageContextRef.current = { ...pageContextRef.current, topic_id: res.topic_id }
      }
      if (res.subject && !pageContextRef.current.subject) {
        pageContextRef.current = { ...pageContextRef.current, subject: res.subject }
      }
      if (Array.isArray(res.pending_plan) && res.pending_plan.length >= 2 && res.topic_id) {
        const wf = restoreWorkflow({
          topicId: res.topic_id,
          topicTitle: res.subject ?? 'lesson',
          steps: res.pending_plan as WorkflowStep[],
          currentIndex: res.plan_index ?? 0,
        })
        if (wf) {
          announce(`Restored your previous learning plan (${wf.steps.length} steps). Say "continue my previous task" to resume, or "cancel that task" to stop.`)
        }
      }
    }).catch(() => {
      // Fail silently — restored context is optional convenience, never a blocker.
    })
  }, [announce, auth.loading, user?.id])

  useEffect(() => {
    const onStepComplete = (event: Event) => {
      const detail = (event as CustomEvent<{ step?: WorkflowStep; topicId?: number }>).detail
      if (!detail?.step) return
      const upcoming = peekNextWorkflowStep()
      if (!upcoming) return
      const active = upcoming.workflow
      if (active.steps[active.currentIndex] !== detail.step) return
      if (detail.topicId !== undefined && active.topicId !== detail.topicId) return
      cancelAutoAdvance()
      const lang = responseLangRef.current
      const notice = lang === 'hi'
        ? 'अगले चरण पर जा रही हूँ। रुकने के लिए "stop" या "ruko" बोलें।'
        : lang === 'mr'
          ? 'पुढील टप्प्यावर जात आहे. थांबण्यासाठी "stop" किंवा "ruko" म्हणा.'
          : lang === 'hinglish'
            ? 'Agle step par ja rahe hain. Rukne ke liye "stop" ya "ruko" boliye.'
            : 'Moving to the next step shortly. Say "stop" or "pause" to stay here.'
      announce(notice)
      autoAdvanceTimer.current = window.setTimeout(() => {
        autoAdvanceTimer.current = null
        const next = advanceWorkflow()
        if (!next) return
        navigate(workflowRoute(next.step, next.workflow.topicId))
        const msg = describeWorkflowStep(
          next.step,
          next.workflow.currentIndex,
          next.workflow.steps.length,
          next.workflow.topicTitle,
          responseLangRef.current,
        )
        announce(msg)
        lastReply.current = msg
      }, 2500)
    }
    window.addEventListener(WORKFLOW_COMPLETE_EVENT, onStepComplete)
    return () => {
      window.removeEventListener(WORKFLOW_COMPLETE_EVENT, onStepComplete)
      cancelAutoAdvance()
    }
  }, [announce, cancelAutoAdvance, navigate])

  return <Ctx.Provider value={{ run, register, registerDiagram, setContext, listening, voiceState, voiceError, startListening, stopListening, toggleSession, tell, sessionActive }}>{children}</Ctx.Provider>
}
