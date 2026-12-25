import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAnnounce } from '../a11y'
import { api, ApiError } from '../api'
import { useAuth } from '../auth'
import type { ProgressSummary } from '../types'
import { matchTopics, parseCommand, type Intent } from './intents'
import { say, SPEECH_LANG, type VoiceLang } from './messages'

export type PageAction =
  | 'next_question' | 'previous_question' | 'repeat' | 'check_answer' | 'submit' | 'next_topic' | 'previous_topic'
  | 'select_option' | 'dictate_answer' | 'confirm_answer' | 'correct_answer' | 'cancel_answer'
  | 'edit_answer'
  | 'dictate_question' | 'send_question' | 'start_lesson'
  | 'next_section' | 'previous_section' | 'resume_lesson' | 'focus_email' | 'focus_password' | 'focus_name' | 'focus_class'
  | 'set_language' | 'help' | 'confirmation_prompt'
type Handlers = Partial<Record<PageAction, (arg?: string) => string | void>>

interface AvailableTopic { id: number; title: string; title_hi: string | null; subject_slug: string; class_level: number }

interface VoiceCtx {
  run: (text: string, viaSpeech?: boolean) => Promise<string>
  register: (h: Handlers) => () => void
  listening: boolean
  startListening: () => void
  stopListening: () => void
}
const Ctx = createContext<VoiceCtx>({ run: async () => '', register: () => () => {}, listening: false, startListening: () => {}, stopListening: () => {} })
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

/** Speak a response with the browser's speech synthesis, if present. */
export function speak(text: string, lang: VoiceLang) {
  const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined
  if (!synth || typeof SpeechSynthesisUtterance === 'undefined') return false
  synth.cancel()
  const u = new SpeechSynthesisUtterance(text)
  u.lang = SPEECH_LANG[lang]
  synth.speak(u)
  return true
}

const ACTION_LABEL: Record<PageAction, string> = {
  next_question: 'Next question', previous_question: 'Previous question', repeat: 'Repeat', check_answer: 'Check answer',
  submit: 'Submit', next_topic: 'Next topic', previous_topic: 'Previous topic',
  select_option: 'Select an option', dictate_answer: 'Answer', confirm_answer: 'Confirm answer',
  correct_answer: 'Correct answer', cancel_answer: 'Cancel answer', start_lesson: 'Start lesson', resume_lesson: 'Resume lesson',
  dictate_question: 'Question', send_question: 'Send question', next_section: 'Next section', previous_section: 'Previous section',
  focus_email: 'Email', focus_password: 'Password', focus_name: 'Name', focus_class: 'Class', help: 'Help',
  set_language: 'Change language setting', confirmation_prompt: 'Confirmation', edit_answer: 'Edit answer',
}

interface RecognitionResult {
  transcript: string
  isFinal?: boolean
}
interface Recognition {
  lang: string
  continuous: boolean
  interimResults: boolean
  maxAlternatives: number
  onresult: ((event: { resultIndex: number; results: ArrayLike<ArrayLike<RecognitionResult>> }) => void) | null
  onerror: ((event: { error: string }) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
  abort: () => void
}
type RecognitionCtor = new () => Recognition
type SpeechWindow = Window & { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor }

export function speechRecognitionAvailable() {
  if (typeof window === 'undefined') return false
  const w = window as SpeechWindow
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition)
}

export function VoiceProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate()
  const location = useLocation()
  const announce = useAnnounce()
  const { user } = useAuth()
  const voiceCommandLanguage = (user?.voice_command_language ?? 'en') as VoiceLang
  const voiceResponseLanguage = (user?.voice_response_language ?? 'en') as VoiceLang
  const handlers = useRef<Handlers>({})
  const topics = useRef<AvailableTopic[] | null>(null)
  const pathRef = useRef(location.pathname)
  pathRef.current = location.pathname
  // A consequential action (assessment submission) waiting for a spoken or typed "yes".
  const pending = useRef<{ action: PageAction; path: string; expires: number; prompt: string } | null>(null)
  const lastReply = useRef('')
  const recognitionRef = useRef<Recognition | null>(null)
  const intendedListening = useRef(false)
  const generationRef = useRef(0)
  const retryRef = useRef(0)
  const silenceTimerRef = useRef<number | null>(null)
  const restartTimerRef = useRef<number | null>(null)
  const lastVoiceCommand = useRef<{ text: string; path: string; at: number } | null>(null)
  const previousUser = useRef(user)
  const runRef = useRef<(text: string, viaSpeech?: boolean) => Promise<string>>(async () => '')
  const [listening, setListening] = useState(false)

  const register = useCallback((h: Handlers) => {
    handlers.current = h
    return () => { if (handlers.current === h) handlers.current = {} }
  }, [])

  const stopListening = useCallback(() => {
    intendedListening.current = false
    generationRef.current += 1
    retryRef.current = 0
    if (silenceTimerRef.current !== null) window.clearTimeout(silenceTimerRef.current)
    if (restartTimerRef.current !== null) window.clearTimeout(restartTimerRef.current)
    silenceTimerRef.current = null
    restartTimerRef.current = null
    const active = recognitionRef.current
    recognitionRef.current = null
    try { active?.abort() } catch { /* Recognition may already have stopped. */ }
    window.speechSynthesis?.cancel()
    setListening(false)
  }, [])

  const startListening = useCallback(() => {
    if (intendedListening.current) return
    const w = window as SpeechWindow
    const RecognitionCtor = w.SpeechRecognition ?? w.webkitSpeechRecognition
    if (!RecognitionCtor) {
      announce(say('no_mic', voiceResponseLanguage), 'assertive')
      return
    }
    intendedListening.current = true
    const generation = ++generationRef.current
    retryRef.current = 0
    lastVoiceCommand.current = null
    setListening(true)
    announce(say('listening', voiceResponseLanguage))

    const create = () => {
      if (!intendedListening.current || generation !== generationRef.current) return
      let r: Recognition
      try {
        r = new RecognitionCtor()
      } catch {
        stopListening()
        announce(say('mic_error', voiceResponseLanguage), 'assertive')
        return
      }
      r.lang = SPEECH_LANG[voiceCommandLanguage]
      r.continuous = true
      r.interimResults = false
      r.maxAlternatives = 1
      r.onresult = (event) => {
        if (!intendedListening.current || generation !== generationRef.current) return
        if (silenceTimerRef.current !== null) window.clearTimeout(silenceTimerRef.current)
        retryRef.current = 0
        const index = Math.min(event.resultIndex, event.results.length - 1)
        const result = event.results[index]?.[0]
        const transcript = result?.transcript.trim()
        if (transcript && result?.isFinal !== false) {
          const normalized = transcript.toLocaleLowerCase().replace(/\s+/g, ' ')
          const previous = lastVoiceCommand.current
          const now = Date.now()
          if (!previous || previous.text !== normalized || previous.path !== pathRef.current || now - previous.at > 1800) {
            lastVoiceCommand.current = { text: normalized, path: pathRef.current, at: now }
            void runRef.current(transcript, true)
          }
        }
        silenceTimerRef.current = window.setTimeout(() => {
          if (intendedListening.current && generation === generationRef.current && recognitionRef.current === r) r.stop()
        }, 10_000)
      }
      r.onerror = (event) => {
        if (!intendedListening.current || generation !== generationRef.current) return
        const lang = voiceResponseLanguage
        const fatal = ['not-allowed', 'service-not-allowed', 'audio-capture', 'language-not-supported', 'bad-grammar'].includes(event.error)
        const key = event.error === 'not-allowed' || event.error === 'service-not-allowed' ? 'mic_denied'
          : event.error === 'audio-capture' ? 'mic_missing'
          : event.error === 'network' ? 'mic_network'
          : event.error === 'aborted' || event.error === 'no-speech' ? null : 'mic_error'
        if (key && (fatal || retryRef.current === 0)) announce(say(key, lang), 'assertive')
        if (fatal) {
          stopListening()
          return
        }
        retryRef.current += 1
      }
      r.onend = () => {
        if (generation !== generationRef.current) return
        if (!intendedListening.current) { setListening(false); return }
        if (retryRef.current >= 5) {
          stopListening()
          announce(say('mic_error', voiceResponseLanguage), 'assertive')
          return
        }
        const delay = Math.min(500 * 2 ** retryRef.current, 8_000)
        restartTimerRef.current = window.setTimeout(() => {
          restartTimerRef.current = null
          if (intendedListening.current && generation === generationRef.current) create()
        }, delay)
      }
      recognitionRef.current = r
      window.speechSynthesis?.cancel()
      try {
        r.start()
      } catch (error) {
        if (error instanceof DOMException && error.name === 'InvalidStateError') r.onend?.()
        else {
          stopListening()
          announce(say('mic_error', voiceResponseLanguage), 'assertive')
        }
      }
    }
    create()
  }, [announce, stopListening, voiceCommandLanguage, voiceResponseLanguage])

  useEffect(() => {
    function onVoiceShortcut(event: KeyboardEvent) {
      if (!event.altKey || !event.shiftKey || event.ctrlKey || event.metaKey || event.key.toLowerCase() !== 'v') return
      event.preventDefault()
      if (intendedListening.current) stopListening()
      else startListening()
    }
    window.addEventListener('keydown', onVoiceShortcut)
    return () => window.removeEventListener('keydown', onVoiceShortcut)
  }, [startListening, stopListening])

  const run = useCallback(async (text: string, viaSpeech = false) => {
    const lang = (user?.voice_response_language ?? 'en') as VoiceLang
    const intent: Intent = parseCommand(text)
    const topicId = pathRef.current.match(/^\/topics\/(\d+)/)?.[1]
    let reply = ''
    const go = (to: string, label: string) => { navigate(to); reply = say('opening', lang, label) }

    const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined
    const waiting = pending.current && pending.current.expires > Date.now() && pending.current.path === pathRef.current ? pending.current : null
    if (intent.type !== 'yes' && intent.type !== 'no') pending.current = null

    switch (intent.type) {
      case 'yes': {
        pending.current = null
        if (!waiting) { reply = say('nothing_to_confirm', lang); break }
        const h = handlers.current[waiting.action]
        reply = h ? (h() || '') : say('not_here', lang, ACTION_LABEL[waiting.action])
        break
      }
      case 'no': pending.current = null; reply = waiting ? say('cancelled', lang) : say('nothing_to_confirm', lang); break
      case 'stop_speaking': synth?.cancel(); announce(say('stopped', lang)); return say('stopped', lang)
      case 'pause_speaking': if (synth?.speaking) { synth.pause(); announce(say('paused', lang)); return say('paused', lang) } reply = say('nothing_to_repeat', lang); break
      case 'resume_speaking': if (synth?.paused) { synth.resume(); return '' } reply = say('nothing_to_repeat', lang); break
      case 'dashboard': go('/', 'dashboard'); break
      case 'settings': go('/settings', 'settings'); break
      case 'progress': {
        try {
          const progress = await api.get<ProgressSummary>('/api/progress')
          reply = lang === 'hi'
            ? `आपने ${progress.available_topics} में से ${progress.topics_completed} विषय पूरे किए हैं। ${progress.topics_started} विषय शुरू किए हैं।`
            : lang === 'mr'
              ? `तुम्ही ${progress.available_topics} पैकी ${progress.topics_completed} धडे पूर्ण केले आहेत आणि ${progress.topics_started} धडे सुरू केले आहेत.`
              : lang === 'hinglish'
              ? `Aapne ${progress.available_topics} mein se ${progress.topics_completed} topics complete kiye hain. ${progress.topics_started} topics shuru kiye hain.`
              : `You have completed ${progress.topics_completed} of ${progress.available_topics} available topics and started ${progress.topics_started}.`
          if (progress.recent[0]) {
            const recent = progress.recent[0]
            reply += lang === 'hi' ? ` हाल का विषय: ${recent.topic_title}।`
              : lang === 'mr' ? ` अलीकडचा धडा: ${recent.topic_title}.`
              : lang === 'hinglish' ? ` Aakhri topic: ${recent.topic_title}.`
                : ` Your most recent topic is ${recent.topic_title}.`
          }
        } catch (e) {
          reply = e instanceof ApiError ? e.message : 'Could not load your progress. Check your connection and try again.'
        }
        break
      }
      case 'explain_simple': {
        if (!topicId) {
          reply = lang === 'hi' ? 'पहले कोई पाठ खोलिए, फिर सरल भाषा में समझाने के लिए कहिए।'
            : lang === 'hinglish' ? 'Pehle koi lesson kholiye, phir simple explanation maangiye.'
              : 'Open a lesson first, then ask for a simple explanation.'
          break
        }
        const query = new URLSearchParams({ voice_explain: '1', language: intent.language, request: String(Date.now()) })
        navigate(`/topics/${topicId}/ask?${query.toString()}`)
        reply = intent.language === 'hi'
          ? 'इस पाठ को सरल हिंदी में समझाने के लिए AI Teacher से पूछ रही हूँ।'
          : 'Asking the AI Teacher to explain this lesson simply.'
        break
      }
      case 'set_language': {
        const h = handlers.current.set_language
        reply = h ? (h(`${intent.field}:${intent.value}`) || '') : say('not_here', lang, ACTION_LABEL.set_language)
        break
      }
      case 'go_back': navigate(-1); reply = lang === 'en' ? 'Going back.' : lang === 'hi' ? 'वापस जा रहे हैं।' : 'Wapas ja rahe hain.'; break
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
      case 'open_subject': {
        const cls = intent.classLevel ?? (user?.class_level === 12 ? 12 : 11)
        go(`/class/${cls}/${intent.subject}`, `Class ${cls === 11 ? 'XI' : 'XII'} ${intent.subject}`)
        break
      }
      case 'open_topic': {
        if (!topics.current) {
          try {
            topics.current = await api.get<AvailableTopic[]>('/api/available-topics')
          } catch (e) {
            reply = e instanceof ApiError ? e.message : 'Could not load available topics. Check your connection and try again.'
            break
          }
        }
        const found = matchTopics(intent.query, topics.current)
        if (found.length === 1) go(`/topics/${found[0].id}`, found[0].title)
        else if (found.length > 1) reply = say('ambiguous_topic', lang, found.map((f) => f.title).join(', '))
        else reply = say('topic_not_found', lang, intent.query)
        break
      }
      case 'practice': case 'assessment': case 'ask_teacher': {
        const seg = intent.type === 'practice' ? 'practice' : intent.type === 'assessment' ? 'assessment' : 'ask'
        const label = intent.type === 'practice' ? 'practice' : intent.type === 'assessment' ? 'assessment' : 'AI Teacher'
        if (topicId) go(`/topics/${topicId}/${seg}`, label)
        else if (seg === 'ask') go('/ask', label)
        else reply = say('not_here', lang, label) + (lang === 'en' ? ' Open a topic first.' : lang === 'hi' ? ' पहले कोई टॉपिक खोलिए।' : ' Pehle koi topic kholiye.')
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
          reply = intent.type === 'select_option' ? `Selected option ${intent.option}.` : 'Answer entered.'
        }         else if (intent.type === 'send_question') reply = say('not_here', lang, ACTION_LABEL.send_question)
        else if (intent.type === 'dictate_question') reply = say('not_here', lang, ACTION_LABEL.dictate_question)
        else reply = say('not_here', lang, ACTION_LABEL[intent.type])
        break
      }
      default: {
        const captureQuestion = handlers.current.dictate_question
        reply = intent.type === 'unknown' && captureQuestion
          ? captureQuestion(text) || say('question_captured', lang)
          : say('not_understood', lang)
      }
    }
    if (reply) {
      lastReply.current = reply
      // Spoken commands get a spoken reply; typed commands rely on the live region (and the user's screen reader).
      if (!(viaSpeech && speak(reply, lang))) announce(reply)
    }
    return reply
  }, [navigate, announce, user])
  useEffect(() => { runRef.current = run }, [run])

  useEffect(() => stopListening, [stopListening])
  useEffect(() => {
    if (previousUser.current && !user) stopListening()
    previousUser.current = user
  }, [stopListening, user])

  return <Ctx.Provider value={{ run, register, listening, startListening, stopListening }}>{children}</Ctx.Provider>
}
