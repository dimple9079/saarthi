import { createContext, useCallback, useContext, useEffect, useRef, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAnnounce } from '../a11y'
import { api } from '../api'
import { useAuth } from '../auth'
import { matchTopic, parseCommand, type Intent } from './intents'
import { say, SPEECH_LANG, type VoiceLang } from './messages'

export type PageAction = 'next_question' | 'previous_question' | 'repeat' | 'check_answer' | 'submit' | 'next_topic' | 'previous_topic'
type Handlers = Partial<Record<PageAction, () => string | void>>

interface AvailableTopic { id: number; title: string; title_hi: string | null; subject_slug: string; class_level: number }

interface VoiceCtx {
  run: (text: string, viaSpeech?: boolean) => Promise<string>
  register: (h: Handlers) => () => void
}
const Ctx = createContext<VoiceCtx>({ run: async () => '', register: () => () => {} })
export const useVoice = () => useContext(Ctx)

/** Pages call this to expose their own actions (next question, submit, repeat...) to commands. */
export function usePageCommands(handlers: Handlers) {
  const { register } = useVoice()
  const ref = useRef(handlers)
  ref.current = handlers
  useEffect(() => {
    const proxy: Handlers = {}
    for (const k of Object.keys(handlers) as PageAction[]) proxy[k] = () => ref.current[k]?.()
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
}

export function VoiceProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate()
  const location = useLocation()
  const announce = useAnnounce()
  const { user } = useAuth()
  const handlers = useRef<Handlers>({})
  const topics = useRef<AvailableTopic[] | null>(null)
  const pathRef = useRef(location.pathname)
  pathRef.current = location.pathname

  const register = useCallback((h: Handlers) => {
    handlers.current = h
    return () => { if (handlers.current === h) handlers.current = {} }
  }, [])

  const run = useCallback(async (text: string, viaSpeech = false) => {
    const lang = (user?.voice_response_language ?? 'en') as VoiceLang
    const intent: Intent = parseCommand(text)
    const topicId = pathRef.current.match(/^\/topics\/(\d+)/)?.[1]
    let reply = ''
    const go = (to: string, label: string) => { navigate(to); reply = say('opening', lang, label) }

    switch (intent.type) {
      case 'dashboard': go('/', 'dashboard'); break
      case 'settings': go('/settings', 'settings'); break
      case 'go_back': navigate(-1); reply = lang === 'en' ? 'Going back.' : lang === 'hi' ? 'वापस जा रहे हैं।' : 'Wapas ja rahe hain.'; break
      case 'help': reply = say('help', lang); break
      case 'open_subject': {
        const cls = intent.classLevel ?? (intent.subject === 'physics' ? 11 : (user?.class_level ?? 12))
        go(`/class/${cls}/${intent.subject}`, `Class ${cls === 11 ? 'XI' : 'XII'} ${intent.subject}`)
        break
      }
      case 'open_topic': {
        if (!topics.current) topics.current = await api.get<AvailableTopic[]>('/api/available-topics').catch(() => [])
        const t = matchTopic(intent.query, topics.current)
        if (t) go(`/topics/${t.id}`, t.title)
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
      case 'next_question': case 'previous_question': case 'repeat': case 'check_answer': case 'submit':
      case 'next_topic': case 'previous_topic': {
        const h = handlers.current[intent.type]
        reply = h ? (h() || '') : say('not_here', lang, ACTION_LABEL[intent.type])
        break
      }
      default: reply = say('not_understood', lang)
    }
    if (reply) {
      // Spoken commands get a spoken reply; typed commands rely on the live region (and the user's screen reader).
      if (!(viaSpeech && speak(reply, lang))) announce(reply)
    }
    return reply
  }, [navigate, announce, user])

  return <Ctx.Provider value={{ run, register }}>{children}</Ctx.Provider>
}
