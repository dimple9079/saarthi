import { useEffect, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { PageHeading, useAnnounce } from '../lib/a11y'
import { api, ApiError } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useApi } from '../lib/useApi'
import type { AskResult, PracticeSet, User } from '../lib/types'
import { Breadcrumbs } from '../components/Status'
import { speak, usePageCommands, useVoice, useVoiceContext } from '../lib/voice/VoiceProvider'
import { clearConversationHistory, getConversationHistory, recordConversationTurn } from '../lib/voice/context'
import { say, type VoiceLang } from '../lib/voice/messages'
import { spokenTeacherResult } from '../lib/teacherSpeech'
import { reply } from '../lib/voice/replies'

const LANGS = [
  { v: 'en', label: 'English' },
  { v: 'hi', label: 'Hindi' },
  { v: 'hinglish', label: 'Hinglish (Hindi in English letters)' },
] as const

const MODES = [
  { v: 'auto', label: 'Auto (matches your question)' },
  { v: 'simple', label: 'Simple (plain everyday words)' },
  { v: 'detailed', label: 'Detailed (step by step with units)' },
  { v: 'example', label: 'Example-based (grounded in lesson)' },
  { v: 'exam', label: 'Exam-oriented (CBSE steps & pitfalls)' },
] as const

export default function AskTeacherPage() {
  const { topicId } = useParams()
  const [searchParams] = useSearchParams()
  const { user, setUser } = useAuth()
  const { tell } = useVoice()
  const announce = useAnnounce()
  // Topic title for context; the practice endpoint is light and never reveals answers.
  const topic = useApi<PracticeSet>(topicId ? `/api/topics/${topicId}/practice` : null)
  const status = useApi<{ configured: boolean }>('/api/ai-teacher/status')
  const voiceExplainRequest = searchParams.get('voice_explain') === '1' ? searchParams.get('request') : null
  const voiceQuery = searchParams.get('voice_q')?.trim().slice(0, 500) || null
  const voiceQueryRequest = voiceQuery ? searchParams.get('request') : null
  const requestedVoiceExplainLanguage = searchParams.get('language')
  const voiceExplainLanguage = requestedVoiceExplainLanguage === 'hi' || requestedVoiceExplainLanguage === 'hinglish'
    ? requestedVoiceExplainLanguage : 'en'
  const [question, setQuestion] = useState(voiceExplainRequest ? 'Explain this topic simply.' : voiceQuery ?? '')
  const [lang, setLang] = useState<string>(voiceExplainRequest ? voiceExplainLanguage : user?.explanation_language ?? 'en')
  const [mode, setMode] = useState<'auto' | 'simple' | 'detailed' | 'example' | 'exam'>('auto')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<AskResult | null>(null)
  const [asked, setAsked] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const [history, setHistory] = useState<{ role: 'user' | 'assistant'; content: string }[]>(() =>
    voiceQuery ? getConversationHistory() : [],
  )
  const resultRef = useRef<HTMLHeadingElement>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const answerByVoice = useRef(false)
  const autoAskedVoiceRequest = useRef<string | null>(null)

  useEffect(() => { setHistory([]) }, [topicId])

  useEffect(() => { if (result) resultRef.current?.focus() }, [result])
  useEffect(() => {
    const reqId = voiceExplainRequest ?? voiceQueryRequest
    if (!reqId || autoAskedVoiceRequest.current === reqId) return
    autoAskedVoiceRequest.current = reqId
    answerByVoice.current = true
    if (voiceExplainRequest) {
      setLang(voiceExplainLanguage)
      setQuestion('Explain this topic simply.')
    } else if (voiceQuery) {
      setQuestion(voiceQuery)
    }
    window.setTimeout(() => {
      if (autoAskedVoiceRequest.current === reqId) formRef.current?.requestSubmit()
    }, 0)
  }, [voiceExplainLanguage, voiceExplainRequest, voiceQuery, voiceQueryRequest])
  useVoiceContext({
    page: 'ask_teacher',
    topic_id: topicId ? Number(topicId) : undefined,
    topic_title: topic.data?.topic_title,
  })
  const voiceLanguage = (user?.voice_response_language ?? 'en') as VoiceLang
  usePageCommands({
    repeat: () => (!result ? reply('no_teacher_answer', voiceLanguage) : spokenTeacherResult(result)),
    dictate_question: (spoken) => {
      if (!spoken?.trim()) return reply('no_question_heard', voiceLanguage)
      answerByVoice.current = true
      setQuestion(spoken.trim().slice(0, 500))
      setErr(null)
      document.getElementById('ai-question')?.focus()
      return say('question_captured', (user?.voice_response_language ?? 'en') as VoiceLang)
    },
    send_question: () => {
      if (busy) return reply('teacher_busy', voiceLanguage)
      answerByVoice.current = true
      formRef.current?.requestSubmit()
      return say('question_submitting', (user?.voice_response_language ?? 'en') as VoiceLang)
    },
    help: () => say('teacher_help', (user?.voice_response_language ?? 'en') as VoiceLang),
  })

  useEffect(() => {
    if (!result) return
    const fromVoice = answerByVoice.current
    answerByVoice.current = false
    const response = spokenTeacherResult(result)
    if (!response) {
      announce(result.message || 'The AI Teacher returned an empty response.', 'assertive')
      return
    }
    if (!tell(response, fromVoice)) {
      if (fromVoice && speak(response, (user?.voice_response_language ?? 'en') as VoiceLang)) return
      announce(response)
    }
  }, [announce, result, tell, user?.voice_response_language])

  const title = topic.data?.topic_title

  async function changeLang(v: string) {
    setLang(v)
    try {
      setUser(await api.patch<User>('/api/auth/me', { explanation_language: v }))
    } catch (e) {
      announce(e instanceof ApiError ? e.message : 'Could not save your explanation language preference.', 'assertive')
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    const q = question.trim()
    if (q.length < 2) {
      const m = 'Please say or type a question first.'
      const fromVoice = answerByVoice.current
      answerByVoice.current = false
      setErr(m)
      if (!tell(m, fromVoice)) announce(m, 'assertive')
      return
    }
    setBusy(true)
    setErr(null)
    setResult(null)
    announce(reply('teacher_thinking', voiceLanguage))
    try {
      const r = await api.post<AskResult>('/api/ai-teacher/ask', {
        question: q, explanation_language: lang, explanation_mode: mode, topic_id: topicId ? Number(topicId) : null,
        quick_explain: Boolean(voiceExplainRequest) && q === 'Explain this topic simply.',
        history: history.slice(-6),
      })
      setAsked(q)
      setResult(r)
      if (r.outcome === 'answered' && r.answer) {
        const userTurn = { role: 'user' as const, content: q.slice(0, 500) }
        const assistantTurn = { role: 'assistant' as const, content: r.answer.slice(0, 600) }
        if (r.topic_shift_detected) {
          clearConversationHistory()
          recordConversationTurn('user', userTurn.content)
          recordConversationTurn('assistant', assistantTurn.content)
          setHistory([userTurn, assistantTurn])
        } else {
          recordConversationTurn('user', userTurn.content)
          recordConversationTurn('assistant', assistantTurn.content)
          setHistory((prev) => [...prev, userTurn, assistantTurn].slice(-6))
        }
      }
    } catch (e) {
      const m = e instanceof ApiError ? e.message : 'Could not reach the AI Teacher.'
      setErr(m)
      const fromVoice = answerByVoice.current
      answerByVoice.current = false
      if (!tell(m, fromVoice)) {
        if (fromVoice && speak(m, (user?.voice_response_language ?? 'en') as VoiceLang)) return
        announce(m, 'assertive')
      }
    } finally {
      setBusy(false)
    }
  }

  const heading = result?.outcome === 'answered' ? 'Answer' : result?.outcome === 'no_content' ? 'No reliable answer' : 'AI Teacher unavailable'

  return (
    <>
      <Breadcrumbs items={[{ label: 'Dashboard', to: '/' }, ...(title ? [{ label: title, to: `/topics/${topicId}` }] : []), { label: 'Ask the AI Teacher' }]} />
      <PageHeading title={title ? `Ask the AI Teacher: ${title}` : 'Ask the AI Teacher'} eyebrow="Answers only from approved lessons">
        Ask the AI Teacher{title ? `: ${title}` : ''}
      </PageHeading>
      <p className="mb-6 text-lg text-muted max-w-3xl">
        The AI Teacher answers only from approved SAARTHI lessons. If the lessons do not cover your question, it will say so instead of guessing.
      </p>
      {status.data && !status.data.configured && (
        <p className="mb-6 notice notice-warn max-w-3xl">
          The AI Teacher is not switched on for this server. You can still ask: you will get the matching passages from your lessons. Lessons, practice and assessments work normally.
        </p>
      )}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start">
      <form ref={formRef} onSubmit={submit} noValidate className="atlas-panel p-5 sm:p-7 min-w-0">
        <label htmlFor="ai-question" className="label text-lg">Your question</label>
        <p id="ai-question-hint" className="hint mb-2">For example: What is the difference between speed and velocity? You can type in English, Hindi or Hinglish. While listening, speak your question; say “send question” to ask it.</p>
        <textarea id="ai-question" aria-describedby="ai-question-hint" rows={4} maxLength={500} value={question}
          onChange={(e) => setQuestion(e.target.value)} className="field" />
        <label htmlFor="ai-lang" className="label mt-4">Explain in</label>
        <select id="ai-lang" value={lang} onChange={(e) => changeLang(e.target.value)} className="field">
          {LANGS.map((l) => <option key={l.v} value={l.v}>{l.label}</option>)}
        </select>
        <label htmlFor="ai-mode" className="label mt-4">Explanation style</label>
        <select id="ai-mode" value={mode} onChange={(e) => setMode(e.target.value as typeof mode)} className="field">
          {MODES.map((m) => <option key={m.v} value={m.v}>{m.label}</option>)}
        </select>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button type="submit" aria-disabled={busy} data-busy={busy} className="btn btn-primary">
            {busy ? 'Thinking…' : 'Ask'}
          </button>
          {history.length > 0 && (
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => {
                setHistory([])
                clearConversationHistory()
                setResult(null)
                setAsked('')
                setErr(null)
                announce('Started a new AI Teacher conversation.')
              }}
            >
              New conversation
            </button>
          )}
          <span aria-hidden="true" className="text-sm text-muted">{question.length} / 500</span>
        </div>
        {busy && (
          <p className="mt-4 flex items-center gap-3" role="status">
            <span aria-hidden="true" className="flex gap-1">
              {[0, 1, 2].map((i) => <span key={i} className="w-2 h-2 rounded-full bg-[var(--accent)] animate-bounce" style={{ animationDelay: `${i * 120}ms` }} />)}
            </span>
            The AI Teacher is thinking. This can take up to a minute.
          </p>
        )}
        {err && <p role="alert" className="mt-3 font-semibold text-[var(--bad)]">{err}</p>}
      </form>

      <div className="min-w-0" aria-hidden={!result ? true : undefined}>
      {!result && (
        <div className="hidden lg:flex card-soft p-7 min-h-[16rem] flex-col justify-center">
          <p className="display text-3xl">Ask <span className="accent-serif">anything</span> from your lessons.</p>
          <p className="text-muted mt-3">Your answer appears here, with links to the lesson sections it came from.</p>
        </div>
      )}
      {result && (
        <section aria-labelledby="ai-result-heading" className="card p-5 sm:p-7 pop-in">
          <p className="eyebrow mb-2" aria-hidden="true">AI Teacher</p>
          <h2 id="ai-result-heading" ref={resultRef} tabIndex={-1} className="h2">{heading}</h2>
          <p className="text-muted mb-4">Your question: {asked}</p>
          {result.outcome === 'answered' && (
            <>
              <div lang={result.explanation_language === 'hi' ? 'hi' : 'en'} className="notice notice-info !border-l-[var(--accent)] mb-3 whitespace-pre-line">{result.answer}</div>
              <p className="hint mb-4">{result.message}</p>
              <h3 className="h3">Based on these lesson sections</h3>
              <ul className="prose-list">
                {result.sources.map((s, i) => (
                  <li key={i}><Link to={`/topics/${s.topic_id}`} className="font-semibold">{s.topic_title}</Link>, {s.section} ({s.subject}, {s.chapter_title})</li>
                ))}
              </ul>
            </>
          )}
          {result.outcome === 'no_content' && <p className="notice notice-warn pop-in">{result.message}</p>}
          {result.outcome === 'unavailable' && (
            <>
              <p className="notice notice-warn mb-3">{result.message}</p>
              {result.lesson_passages.length > 0 && (
                <>
                  <h3 className="h3">Matching passages from your approved lessons</h3>
                  <ul className="space-y-3">
                    {result.lesson_passages.map((p, i) => (
                      <li key={i} className="card-soft p-4">
                        <p className="font-semibold"><Link to={`/topics/${p.source.topic_id}`}>{p.source.topic_title}</Link>: {p.source.section}</p>
                        <p className="whitespace-pre-line">{p.text}</p>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </>
          )}
        </section>
      )}
      </div>
      </div>
    </>
  )
}
