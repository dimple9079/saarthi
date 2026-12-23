import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { PageHeading, useAnnounce } from '../lib/a11y'
import { api, ApiError } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useApi } from '../lib/useApi'
import type { AskResult, PracticeSet, User } from '../lib/types'
import { Breadcrumbs } from '../components/Status'
import { usePageCommands } from '../lib/voice/VoiceProvider'

const LANGS = [
  { v: 'en', label: 'English' },
  { v: 'hi', label: 'Hindi' },
  { v: 'hinglish', label: 'Hinglish (Hindi in English letters)' },
] as const

export default function AskTeacherPage() {
  const { topicId } = useParams()
  const { user, setUser } = useAuth()
  const announce = useAnnounce()
  // Topic title for context; the practice endpoint is light and never reveals answers.
  const topic = useApi<PracticeSet>(topicId ? `/api/topics/${topicId}/practice` : null)
  const status = useApi<{ configured: boolean }>('/api/ai-teacher/status')
  const [question, setQuestion] = useState('')
  const [lang, setLang] = useState<string>(user?.explanation_language ?? 'en')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<AskResult | null>(null)
  const [asked, setAsked] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const resultRef = useRef<HTMLHeadingElement>(null)

  useEffect(() => { if (result) resultRef.current?.focus() }, [result])
  usePageCommands({
    repeat: () => (!result ? 'There is no answer yet.' : result.outcome === 'answered' ? result.answer ?? '' : `${result.message} ${result.lesson_passages.map((p) => p.text).join(' ')}`),
  })

  const title = topic.data?.topic_title

  async function changeLang(v: string) {
    setLang(v)
    try { setUser(await api.patch<User>('/api/auth/me', { explanation_language: v })) } catch { /* non-critical */ }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    const q = question.trim()
    if (q.length < 2) {
      setErr('Please type a question first.')
      announce('Please type a question first.', 'assertive')
      return
    }
    setBusy(true)
    setErr(null)
    setResult(null)
    announce('The AI Teacher is thinking. This can take up to a minute.')
    try {
      const r = await api.post<AskResult>('/api/ai-teacher/ask', {
        question: q, explanation_language: lang, topic_id: topicId ? Number(topicId) : null,
      })
      setAsked(q)
      setResult(r)
    } catch (e) {
      const m = e instanceof ApiError ? e.message : 'Could not reach the AI Teacher.'
      setErr(m)
      announce(m, 'assertive')
    } finally {
      setBusy(false)
    }
  }

  const heading = result?.outcome === 'answered' ? 'Answer' : result?.outcome === 'no_content' ? 'No reliable answer' : 'AI Teacher unavailable'

  return (
    <>
      <Breadcrumbs items={[{ label: 'Dashboard', to: '/' }, ...(title ? [{ label: title, to: `/topics/${topicId}` }] : []), { label: 'Ask the AI Teacher' }]} />
      <PageHeading title={title ? `Ask the AI Teacher: ${title}` : 'Ask the AI Teacher'}>
        Ask the AI Teacher{title ? `: ${title}` : ''}
      </PageHeading>
      <p className="mb-2">
        The AI Teacher answers only from approved SAARTHI lessons. If the lessons do not cover your question, it will say so instead of guessing.
      </p>
      {status.data && !status.data.configured && (
        <p className="mb-4 border-l-4 border-amber-700 bg-amber-50 p-3">
          The AI Teacher is not switched on for this server. You can still ask: you will get the matching passages from your lessons. Lessons, practice and assessments work normally.
        </p>
      )}

      <form onSubmit={submit} noValidate className="border-2 border-gray-300 rounded bg-white p-4 mb-6">
        <label htmlFor="ai-question" className="block font-semibold mb-1">Your question</label>
        <p id="ai-question-hint" className="text-muted text-sm mb-1">For example: What is the difference between speed and velocity? You can type in English, Hindi or Hinglish.</p>
        <textarea id="ai-question" aria-describedby="ai-question-hint" rows={3} maxLength={500} value={question}
          onChange={(e) => setQuestion(e.target.value)} className="w-full border-2 border-gray-500 rounded p-2" />
        <label htmlFor="ai-lang" className="block font-semibold mt-3 mb-1">Explain in</label>
        <select id="ai-lang" value={lang} onChange={(e) => changeLang(e.target.value)} className="border-2 border-gray-500 rounded p-2">
          {LANGS.map((l) => <option key={l.v} value={l.v}>{l.label}</option>)}
        </select>
        <div className="mt-4">
          <button type="submit" aria-disabled={busy} className="bg-brand text-white font-semibold px-5 py-2 rounded hover:bg-brand-dark aria-disabled:opacity-60">
            {busy ? 'Thinking…' : 'Ask'}
          </button>
        </div>
        {busy && <p className="mt-2" role="status">The AI Teacher is thinking. This can take up to a minute.</p>}
        {err && <p className="mt-2 text-red-800 font-semibold">{err}</p>}
      </form>

      {result && (
        <section aria-labelledby="ai-result-heading" className="mb-8">
          <h2 id="ai-result-heading" ref={resultRef} tabIndex={-1} className="text-2xl font-bold mb-2">{heading}</h2>
          <p className="text-muted mb-2">Your question: {asked}</p>
          {result.outcome === 'answered' && (
            <>
              <div lang={result.explanation_language === 'hi' ? 'hi' : 'en'} className="bg-white border-l-4 border-brand p-3 mb-3 whitespace-pre-line">{result.answer}</div>
              <p className="text-sm mb-3">{result.message}</p>
              <h3 className="text-xl font-semibold mb-1">Based on these lesson sections</h3>
              <ul className="list-disc pl-6">
                {result.sources.map((s, i) => (
                  <li key={i}><Link to={`/topics/${s.topic_id}`}>{s.topic_title}</Link>, {s.section} ({s.subject}, {s.chapter_title})</li>
                ))}
              </ul>
            </>
          )}
          {result.outcome === 'no_content' && <p className="border-l-4 border-amber-700 bg-amber-50 p-3">{result.message}</p>}
          {result.outcome === 'unavailable' && (
            <>
              <p className="border-l-4 border-amber-700 bg-amber-50 p-3 mb-3">{result.message}</p>
              {result.lesson_passages.length > 0 && (
                <>
                  <h3 className="text-xl font-semibold mb-1">Matching passages from your approved lessons</h3>
                  <ul className="space-y-3">
                    {result.lesson_passages.map((p, i) => (
                      <li key={i} className="bg-white border-2 border-gray-300 rounded p-3">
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
    </>
  )
}
