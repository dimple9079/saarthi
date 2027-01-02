import { useEffect, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { PageHeading, useAnnounce } from '../lib/a11y'
import { api, ApiError } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useApi } from '../lib/useApi'
import type { AskResult, PracticeSet, User } from '../lib/types'
import { Breadcrumbs } from '../components/Status'
import LearningProfilePanel, { type MisconceptionDiagnosisItem } from '../components/LearningProfilePanel'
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
  { v: 'analogy', label: 'Analogy (non-visual everyday comparison)' },
  { v: 'guided', label: 'Guided (hint & question, no spoiler)' },
  { v: 'alternative', label: 'Alternative (different mental model)' },
] as const

export function formatQuizQuestionSpeech(q: {
  prompt: string
  options: { id: string; text: string }[] | null
  unit: string | null
}): string {
  const opts = q.options?.length
    ? ' Options: ' + q.options.map((o) => `Option ${o.id.toUpperCase()}: ${o.text}`).join('. ') + '.'
    : q.unit ? ` Answer in ${q.unit}.` : ''
  return `Diagnostic question: ${q.prompt}${opts}`
}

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
  const [mode, setMode] = useState<'auto' | 'simple' | 'detailed' | 'example' | 'exam' | 'analogy' | 'guided' | 'alternative'>('auto')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<AskResult | null>(null)
  const [asked, setAsked] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const [history, setHistory] = useState<{ role: 'user' | 'assistant'; content: string }[]>(() =>
    voiceQuery ? getConversationHistory() : [],
  )
  const [quizQ, setQuizQ] = useState<{
    question_id: number
    topic_id: number
    qtype: string
    prompt: string
    options: { id: string; text: string }[] | null
    unit: string | null
  } | null>(null)
  const [quizSeen, setQuizSeen] = useState<number[]>([])
  const [quizAnswer, setQuizAnswer] = useState('')
  const [quizEval, setQuizEval] = useState<{
    is_correct: boolean
    feedback: string
    next_action: string
    recommended_mode: 'exam' | 'guided' | 'alternative' | 'detailed' | 'example'
    reveal_answer: boolean
    correct_answer: string | null
  } | null>(null)
  const [quizBusy, setQuizBusy] = useState(false)
  const [quizErr, setQuizErr] = useState<string | null>(null)
  const [quizDiagnosticCategory, setQuizDiagnosticCategory] = useState<MisconceptionDiagnosisItem['category'] | null>(null)
  const [socraticHint, setSocraticHint] = useState<{
    level: number
    hint_label: string
    hint: string
    stage: string
    reveals_answer: boolean
    next_hint_level: number | null
    source?: 'deterministic_template' | 'genai_verified' | 'genai_fallback_spoiler_blocked' | 'genai_fallback_ungrounded'
    spoiler_checked?: boolean
  } | null>(null)
  const [socraticBusy, setSocraticBusy] = useState(false)
  const [socraticSessionId, setSocraticSessionId] = useState<string | null>(null)
  const [socraticNotice, setSocraticNotice] = useState<string | null>(null)
  const [profileRefresh, setProfileRefresh] = useState(0)
  const socraticReqRef = useRef(0)
  const socraticDraftTimerRef = useRef<number | null>(null)
  const quizInFlightRef = useRef(false)
  const quizAttemptKeyRef = useRef<string | null>(null)
  const quizDraftKey = user?.id && topicId ? `saarthi:diag-draft:${user.id}:${topicId}` : null

  function clearQuizDraft() {
    if (!quizDraftKey) return
    try { sessionStorage.removeItem(quizDraftKey) } catch { /* ignore storage errors */ }
  }

  function saveQuizDraft(
    q: NonNullable<typeof quizQ>,
    answer: string,
    category: MisconceptionDiagnosisItem['category'] | null,
    seen: number[],
    requestKey: string | null,
  ) {
    if (!quizDraftKey || !user?.id || !topicId || !category) return
    try {
      sessionStorage.setItem(quizDraftKey, JSON.stringify({
        user_id: user.id,
        topic_id: Number(topicId),
        question: q,
        answer,
        category,
        seen,
        request_key: requestKey,
      }))
    } catch { /* ignore storage errors */ }
  }

  // Restore unfinished diagnostic or Socratic session after reload strictly for the same student and topic.
  useEffect(() => {
    const reqId = ++socraticReqRef.current
    setQuizQ(null)
    setQuizEval(null)
    setQuizAnswer('')
    setQuizErr(null)
    setSocraticHint(null)
    setSocraticSessionId(null)
    setSocraticNotice(null)
    setQuizDiagnosticCategory(null)
    quizAttemptKeyRef.current = null
    if (!user?.id || !topicId) return

    let restoredLocal = false
    if (quizDraftKey) {
      try {
        const raw = sessionStorage.getItem(quizDraftKey)
        if (raw) {
          const parsed = JSON.parse(raw) as {
            user_id?: number
            topic_id?: number
            question?: typeof quizQ
            answer?: string
            category?: MisconceptionDiagnosisItem['category']
            seen?: number[]
            request_key?: string | null
          }
          if (parsed.user_id === user.id && parsed.topic_id === Number(topicId) && parsed.question && parsed.category) {
            setQuizQ(parsed.question)
            setQuizAnswer(typeof parsed.answer === 'string' ? parsed.answer : '')
            setQuizDiagnosticCategory(parsed.category)
            setQuizSeen(Array.isArray(parsed.seen) ? parsed.seen : [parsed.question.question_id])
            quizAttemptKeyRef.current = parsed.request_key ?? null
            restoredLocal = true
          } else {
            sessionStorage.removeItem(quizDraftKey)
          }
        }
      } catch {
        try { sessionStorage.removeItem(quizDraftKey) } catch { /* ignore */ }
      }
    }

    // Backend persistent Socratic session continuity (never increments hints_used, never auto-submits).
    void api.get<{
      session_id: string
      topic_id: number
      question_id: number | null
      question: typeof quizQ
      status: string
      stage: string
      hint_level: number
      delivered_hints: Array<{
        level: number
        hint_label: string
        hint: string
        stage: string
        reveals_answer: boolean
        next_hint_level?: number | null
      }>
      answer_draft: string
      diagnostic_category: MisconceptionDiagnosisItem['category'] | null
      seen_question_ids: number[]
    } | null>(`/api/ai-teacher/socratic/session/${topicId}`)
      .then((sess) => {
        if (reqId !== socraticReqRef.current || !sess) return
        if (sess.status === 'completed') {
          if (!restoredLocal) {
            setSocraticSessionId(sess.session_id)
            setSocraticNotice('Your previous Socratic session on this topic is completed. Start a new question when you are ready.')
          }
          return
        }
        if ((sess.status === 'active' || sess.status === 'paused') && sess.question) {
          setSocraticSessionId(sess.session_id)
          setQuizQ(sess.question)
          if (sess.answer_draft) setQuizAnswer(sess.answer_draft)
          if (sess.diagnostic_category) setQuizDiagnosticCategory(sess.diagnostic_category)
          if (Array.isArray(sess.seen_question_ids) && sess.seen_question_ids.length > 0) {
            setQuizSeen(sess.seen_question_ids)
          }
          const lastHint = sess.delivered_hints[sess.delivered_hints.length - 1]
          if (lastHint) {
            setSocraticHint({
              level: lastHint.level,
              hint_label: lastHint.hint_label,
              hint: lastHint.hint,
              stage: lastHint.stage,
              reveals_answer: lastHint.reveals_answer,
              next_hint_level: lastHint.level < 4 ? lastHint.level + 1 : null,
            })
          }
          setSocraticNotice(
            sess.status === 'paused'
              ? 'Session paused. Your question, hints, and answer draft are restored.'
              : 'Resumed your saved Socratic session — no hints were re-counted.',
          )
        }
      })
      .catch(() => { /* ignore transient restore failures */ })
  }, [quizDraftKey, topicId, user?.id])

  // Persist unfinished answer draft to backend SocraticSession (debounced, never auto-submits).
  useEffect(() => {
    if (!topicId || !user?.id || !quizQ || quizEval) return
    if (socraticDraftTimerRef.current) window.clearTimeout(socraticDraftTimerRef.current)
    socraticDraftTimerRef.current = window.setTimeout(() => {
      void api.put(`/api/ai-teacher/socratic/session/${topicId}`, {
        question_id: quizQ.question_id,
        status: 'active',
        stage: socraticHint?.stage ?? 'questioning',
        answer_draft: quizAnswer.slice(0, 400),
        diagnostic_category: quizDiagnosticCategory,
        seen_question_ids: quizSeen,
        new_session: false,
      }).catch(() => { /* ignore background draft save error */ })
    }, 150)
    return () => {
      if (socraticDraftTimerRef.current) window.clearTimeout(socraticDraftTimerRef.current)
    }
  }, [quizQ, quizAnswer, quizDiagnosticCategory, quizEval, quizSeen, socraticHint?.stage, topicId, user?.id])

  // Persist unfinished diagnostic draft on answer change.
  useEffect(() => {
    if (quizQ && quizDiagnosticCategory && !quizEval) {
      saveQuizDraft(quizQ, quizAnswer, quizDiagnosticCategory, quizSeen, quizAttemptKeyRef.current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quizQ, quizAnswer, quizDiagnosticCategory, quizEval, quizSeen, quizDraftKey])

  async function startQuiz(
    excludeIds: number[] = quizSeen,
    diagnosticCategory: MisconceptionDiagnosisItem['category'] | null = quizDiagnosticCategory,
  ) {
    if (!topicId) return
    setQuizBusy(true)
    setQuizErr(null)
    setQuizEval(null)
    setQuizAnswer('')
    setSocraticHint(null)
    setQuizDiagnosticCategory(diagnosticCategory)
    if (!diagnosticCategory) clearQuizDraft()
    try {
      const q = await api.post<{
        question_id: number
        topic_id: number
        qtype: string
        prompt: string
        options: { id: string; text: string }[] | null
        unit: string | null
      }>('/api/ai-teacher/teach/question', {
        topic_id: Number(topicId),
        exclude_question_ids: excludeIds,
      })
      const nextSeen = quizSeen.includes(q.question_id) ? quizSeen : [...quizSeen, q.question_id]
      setQuizQ(q)
      setQuizSeen(nextSeen)
      setSocraticNotice(null)
      quizInFlightRef.current = false
      quizAttemptKeyRef.current = null
      try {
        const created = await api.put<{ session_id: string }>(`/api/ai-teacher/socratic/session/${topicId}`, {
          question_id: q.question_id,
          status: 'active',
          stage: 'questioning',
          answer_draft: '',
          diagnostic_category: diagnosticCategory,
          seen_question_ids: nextSeen,
          new_session: true,
        })
        setSocraticSessionId(created.session_id)
      } catch { /* ignore transient session save error */ }
      if (diagnosticCategory) {
        saveQuizDraft(q, '', diagnosticCategory, nextSeen, null)
        announce(`Diagnostic check loaded for ${diagnosticCategory.replace(/_/g, ' ')}: ${q.prompt}`)
      } else {
        announce(`Diagnostic question loaded: ${q.prompt}`)
      }
    } catch (error) {
      const msg = error instanceof ApiError ? error.message : 'Could not load a diagnostic question.'
      setQuizErr(msg)
      announce(msg, 'assertive')
    } finally {
      setQuizBusy(false)
    }
  }

  async function evaluateQuizAnswer(answerText: string) {
    if (!quizQ || !answerText.trim() || quizInFlightRef.current) return false
    quizInFlightRef.current = true
    setQuizBusy(true)
    setQuizErr(null)
    if (!quizAttemptKeyRef.current) {
      quizAttemptKeyRef.current = quizDiagnosticCategory
        ? `diag-${quizQ.question_id}-${quizDiagnosticCategory}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
        : `teach-${quizQ.question_id}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    }
    const currentKey = quizAttemptKeyRef.current
    try {
      if (quizDiagnosticCategory && topicId) {
        saveQuizDraft(quizQ, answerText, quizDiagnosticCategory, quizSeen, currentKey)
        const dRes = await api.post<{
          id: number
          topic_id: number
          category: string
          is_correct: boolean | null
          previous_status: string
          new_status: string
          duplicate: boolean
        }>('/api/ai-teacher/diagnose/evaluate', {
          topic_id: Number(topicId),
          category: quizDiagnosticCategory,
          question_id: quizQ.question_id,
          response: answerText.trim(),
          request_key: currentKey,
        })
        quizAttemptKeyRef.current = null
        clearQuizDraft()
        const isCorrect = dRes.is_correct === true
        const nextAction = isCorrect
          ? 'increase_challenge'
          : dRes.new_status === 'confirmed'
            ? 'alternative_explanation'
            : 'diagnose_and_hint'
        const recommendedMode: 'exam' | 'guided' | 'alternative' = isCorrect
          ? 'exam'
          : dRes.new_status === 'confirmed'
            ? 'alternative'
            : 'guided'
        const baseMsg = isCorrect
          ? `Diagnosis updated from ${dRes.previous_status.replace(/_/g, ' ')} to ${dRes.new_status.replace(/_/g, ' ')}. This suspected misconception is now rejected.`
          : dRes.new_status === 'confirmed'
            ? `Diagnosis updated from ${dRes.previous_status.replace(/_/g, ' ')} to confirmed. Let us try an alternative explanation.`
            : `Diagnosis updated from ${dRes.previous_status.replace(/_/g, ' ')} to ${dRes.new_status.replace(/_/g, ' ')}. Try a guided hint or another check before confirming.`
        const feedback = dRes.duplicate ? `${baseMsg} (Duplicate submission ignored.)` : baseMsg
        setQuizEval({
          is_correct: isCorrect,
          feedback,
          next_action: nextAction,
          recommended_mode: recommendedMode,
          reveal_answer: false,
          correct_answer: null,
        })
        announce(`${isCorrect ? 'Correct.' : 'Not quite yet.'} ${feedback}`)
        setProfileRefresh((n) => n + 1)
        return true
      }

      const res = await api.post<{
        is_correct: boolean
        feedback: string
        next_action: string
        recommended_mode: 'exam' | 'guided' | 'alternative' | 'detailed' | 'example'
        reveal_answer: boolean
        correct_answer: string | null
      }>('/api/ai-teacher/teach/evaluate', {
        question_id: quizQ.question_id,
        response: answerText.trim(),
        request_key: currentKey,
      })
      quizAttemptKeyRef.current = null
      setQuizEval(res)
      announce(`${res.is_correct ? 'Correct.' : 'Not quite yet.'} ${res.feedback}`)
      setProfileRefresh((n) => n + 1)
      return true
    } catch (error) {
      const msg = error instanceof ApiError ? error.message : 'Could not evaluate your answer.'
      setQuizErr(msg)
      announce(msg, 'assertive')
      return false
    } finally {
      quizInFlightRef.current = false
      setQuizBusy(false)
    }
  }

  async function checkQuizAnswer(e: React.FormEvent) {
    e.preventDefault()
    await evaluateQuizAnswer(quizAnswer)
  }

  function applyRecommendedStrategy(nextMode: 'guided' | 'alternative' | 'detailed' | 'example' | 'exam', promptText: string) {
    setMode(nextMode)
    setQuestion(promptText)
    answerByVoice.current = false
    window.setTimeout(() => formRef.current?.requestSubmit(), 0)
  }

  async function requestSocraticHint(revealFull = false) {
    if (!topicId || !quizQ || socraticBusy) return
    setSocraticBusy(true)
    setQuizErr(null)
    const nextLevel = revealFull ? 4 : Math.min((socraticHint?.level ?? 0) + 1, 4)
    const hintKey = revealFull
      ? undefined
      : `soc-hint-${socraticSessionId ?? `q${quizQ.question_id}`}-${quizQ.question_id}-L${nextLevel}`
    try {
      const hintLang: 'en' | 'hi' | 'hinglish' = lang === 'hi' || lang === 'hinglish' ? lang : 'en'
      const h = await api.post<{
        level: number
        hint_label: string
        hint: string
        stage: string
        reveals_answer: boolean
        next_hint_level: number | null
        source?: 'deterministic_template' | 'genai_verified' | 'genai_fallback_spoiler_blocked' | 'genai_fallback_ungrounded'
        spoiler_checked?: boolean
      }>('/api/ai-teacher/socratic/hint', {
        topic_id: Number(topicId),
        question_id: quizQ.question_id,
        hint_level: nextLevel,
        previous_hint_level: socraticHint && socraticHint.level <= 4 ? socraticHint.level : null,
        reveal_full: revealFull,
        request_key: hintKey,
        student_answer: quizAnswer.trim() || undefined,
        language: hintLang,
      })
      setSocraticHint(h)
      const isVerifiedAi = h.source === 'genai_verified' && h.spoiler_checked === true
      const statusLabel = isVerifiedAi
        ? 'Verified zero-spoiler AI hint'
        : h.source === 'genai_fallback_spoiler_blocked'
          ? 'Safe fallback hint (spoiler blocked)'
          : h.source === 'genai_fallback_ungrounded'
            ? 'Safe fallback hint (ungrounded draft rejected)'
            : 'Deterministic hint'
      announce(`${h.hint_label} (${statusLabel}): ${h.hint}`)
      if (!revealFull) setProfileRefresh((n) => n + 1)
    } catch (error) {
      const msg = error instanceof ApiError ? error.message : 'Could not load a progressive hint right now.'
      setQuizErr(msg)
      announce(msg, 'assertive')
    } finally {
      setSocraticBusy(false)
    }
  }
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
    repeat: () => {
      if (quizQ) return formatQuizQuestionSpeech(quizQ)
      return !result ? reply('no_teacher_answer', voiceLanguage) : spokenTeacherResult(result)
    },
    read_options: () => {
      if (!quizQ) return 'No interactive quiz question is active.'
      if (!quizQ.options?.length) return 'This diagnostic question is not multiple choice.'
      return quizQ.options.map((o) => `Option ${o.id.toUpperCase()}: ${o.text}`).join('. ') + '.'
    },
    start_quiz: () => {
      if (!topicId) return 'Open an approved topic first to start an interactive quiz.'
      void startQuiz([], null)
      return 'Starting an interactive diagnostic quiz on this topic.'
    },
    quiz_hint: () => {
      if (!quizQ) return 'Start an interactive quiz first to request a hint.'
      if (socraticHint && socraticHint.level >= 4 && !socraticHint.reveals_answer) {
        return 'All progressive hints have been shown. Try answering, or ask to show the full explanation.'
      }
      const next = Math.min((socraticHint?.level ?? 0) + 1, 4)
      void requestSocraticHint(false)
      return `Getting progressive hint level ${next} without revealing the final answer.`
    },
    stop_quiz: () => {
      if (!quizQ) return 'No interactive quiz is active right now.'
      setQuizQ(null)
      setQuizEval(null)
      setQuizAnswer('')
      setSocraticHint(null)
      setQuizDiagnosticCategory(null)
      quizAttemptKeyRef.current = null
      clearQuizDraft()
      return 'Exited interactive quiz.'
    },
    select_option: (opt) => {
      if (!quizQ || !opt) return 'No active multiple-choice quiz question.'
      const lower = opt.toLowerCase()
      quizAttemptKeyRef.current = null
      setQuizAnswer(lower)
      return `Selected option ${opt.toUpperCase()}. Say check my answer when you are ready.`
    },
    dictate_answer: (ans) => {
      if (!quizQ || !ans?.trim()) return 'Start an interactive quiz first to dictate an answer.'
      quizAttemptKeyRef.current = null
      setQuizAnswer(ans.trim().slice(0, 240))
      return `Saved draft answer: ${ans.trim()}. Say check my answer to evaluate.`
    },
    correct_answer: (ans) => {
      if (!quizQ || !ans?.trim()) return 'No active quiz answer to correct.'
      quizAttemptKeyRef.current = null
      setQuizAnswer(ans.trim().slice(0, 240))
      return `Updated draft answer to: ${ans.trim()}. Say check my answer to evaluate.`
    },
    check_answer: () => {
      if (!quizQ) return 'Start an interactive quiz first.'
      if (!quizAnswer.trim()) return 'Please provide or dictate an answer before checking.'
      if (quizInFlightRef.current || quizBusy) return 'Checking your previous answer. Please wait.'
      void evaluateQuizAnswer(quizAnswer)
      return 'Checking your answer.'
    },
    next_question: () => {
      if (!topicId) return 'Open an approved topic first.'
      void startQuiz(quizSeen)
      return 'Loading the next diagnostic question.'
    },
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
      if (r.outcome === 'clarification' && (r.clarification_question || r.message)) {
        const cMsg = r.clarification_question ?? r.message
        const fromVoice = answerByVoice.current
        answerByVoice.current = false
        if (!tell(cMsg, fromVoice)) {
          if (fromVoice && speak(cMsg, (user?.voice_response_language ?? 'en') as VoiceLang)) return
          announce(cMsg, 'polite')
        }
      } else if (r.outcome === 'answered' && r.answer) {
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

  const heading = result?.outcome === 'answered'
    ? 'Answer'
    : result?.outcome === 'clarification'
      ? 'Clarification needed'
      : result?.outcome === 'no_content'
        ? 'No reliable answer'
        : 'AI Teacher unavailable'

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
        <select
          id="ai-mode"
          aria-describedby="ai-mode-hint"
          value={mode}
          onChange={(e) => {
            const next = e.target.value as typeof mode
            setMode(next)
            const picked = MODES.find((m) => m.v === next)
            if (picked) announce(`Explanation style set to ${picked.label}.`)
          }}
          className="field"
        >
          {MODES.map((m) => <option key={m.v} value={m.v}>{m.label}</option>)}
        </select>
        <p id="ai-mode-hint" className="hint mt-1">
          Choose Analogy for a non-visual comparison, Guided for a no-spoiler hint, or Alternative for a different mental model.
        </p>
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
          {result.outcome === 'clarification' && (
            <div className="notice notice-info !border-l-[var(--accent)] pop-in">
              <p>{result.clarification_question ?? result.message}</p>
            </div>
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

      {topicId && (
        <LearningProfilePanel
          userId={user?.id}
          topicId={topicId}
          refreshKey={profileRefresh}
          onStartCheck={(category) => void startQuiz([], category)}
          onApplyStrategy={(nextMode) => {
            if (MODES.some((m) => m.v === nextMode)) {
              setMode(nextMode as typeof mode)
              announce(`Explanation style set to ${nextMode}.`)
            }
          }}
        />
      )}

      {topicId && (
        <section aria-labelledby="quiz-heading" className="atlas-panel p-5 sm:p-6 mt-8 max-w-3xl">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <div>
              <h2 id="quiz-heading" className="h2 !mb-0">Interactive teaching check</h2>
              {quizDiagnosticCategory && (
                <p className="text-xs font-medium mt-1">
                  Diagnostic check: <strong className="capitalize">{quizDiagnosticCategory.replace(/_/g, ' ')}</strong>
                </p>
              )}
            </div>
            {!quizQ ? (
              <button type="button" disabled={quizBusy} className="btn btn-primary btn-sm" onClick={() => void startQuiz([], null)}>
                {quizBusy ? 'Loading…' : 'Quiz me interactively'}
              </button>
            ) : (
              <button type="button" className="btn btn-outline btn-sm" onClick={() => { setQuizQ(null); setQuizEval(null); setQuizAnswer(''); setSocraticHint(null); setSocraticNotice(null); setQuizDiagnosticCategory(null); quizAttemptKeyRef.current = null; clearQuizDraft(); if (topicId) void api.delete(`/api/ai-teacher/socratic/session/${topicId}`).catch(() => {}); announce('Exited interactive quiz.') }}>
                Exit interactive quiz
              </button>
            )}
          </div>
          {socraticNotice && <p role="status" className="notice notice-info mb-3 text-sm">{socraticNotice}</p>}
          {quizErr && <p role="alert" className="notice notice-bad mb-3">{quizErr}</p>}
          {!quizQ && (
            <p className="hint">
              Practice one approved diagnostic question at a time. Viewing a question or asking for a hint never awards mastery.
            </p>
          )}
          {quizQ && (
            <form onSubmit={checkQuizAnswer} className="space-y-4">
              <fieldset className="card-soft p-4">
                <legend className="font-semibold mb-2">{quizQ.prompt}</legend>
                {quizQ.qtype === 'mcq' && quizQ.options ? (
                  <div className="space-y-2">
                    {quizQ.options.map((o) => (
                      <label key={o.id} className="option">
                        <input
                          type="radio"
                          name={`teach-q-${quizQ.question_id}`}
                          value={o.id}
                          checked={quizAnswer === o.id}
                          onChange={(e) => { quizAttemptKeyRef.current = null; setQuizAnswer(e.target.value) }}
                        />
                        <span>{o.id.toUpperCase()}: {o.text}</span>
                      </label>
                    ))}
                  </div>
                ) : (
                  <div>
                    <label htmlFor="quiz-answer-input" className="label">Your answer{quizQ.unit ? ` (${quizQ.unit})` : ''}</label>
                    <input
                      id="quiz-answer-input"
                      type="text"
                      className="field"
                      value={quizAnswer}
                      onChange={(e) => { quizAttemptKeyRef.current = null; setQuizAnswer(e.target.value) }}
                    />
                  </div>
                )}
              </fieldset>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => {
                    const spoken = formatQuizQuestionSpeech(quizQ)
                    if (!speak(spoken, voiceLanguage)) announce(spoken)
                    else announce('Reading diagnostic question aloud.')
                  }}
                >
                  Read Question Aloud
                </button>
                <button type="submit" disabled={quizBusy || !quizAnswer.trim()} className="btn btn-primary btn-sm">
                  {quizBusy ? 'Checking…' : 'Check answer'}
                </button>
                <button
                  type="button"
                  disabled={socraticBusy || (socraticHint !== null && socraticHint.level >= 4 && !socraticHint.reveals_answer)}
                  className="btn btn-outline btn-sm"
                  onClick={() => void requestSocraticHint(false)}
                >
                  {socraticBusy
                    ? 'Loading hint…'
                    : socraticHint && socraticHint.next_hint_level
                      ? `Next hint (Level ${socraticHint.next_hint_level})`
                      : socraticHint && socraticHint.level >= 4
                        ? 'All hints shown'
                        : 'Get progressive hint'}
                </button>
                <button type="button" disabled={socraticBusy} className="btn btn-outline btn-sm" onClick={() => void requestSocraticHint(true)}>
                  Show full explanation
                </button>
                <button type="button" disabled={quizBusy} className="btn btn-outline btn-sm" onClick={() => void startQuiz(quizSeen)}>
                  Next diagnostic question
                </button>
              </div>
              {socraticHint && (() => {
                const isVerifiedAi = socraticHint.source === 'genai_verified' && socraticHint.spoiler_checked === true
                const sourceText = isVerifiedAi
                  ? 'Verified zero-spoiler AI hint'
                  : socraticHint.source === 'genai_fallback_spoiler_blocked'
                    ? 'Deterministic fallback hint (AI spoiler blocked)'
                    : socraticHint.source === 'genai_fallback_ungrounded'
                      ? 'Deterministic fallback hint (ungrounded AI draft rejected)'
                      : 'Deterministic guided hint'
                return (
                  <div role="status" aria-live="polite" className="notice notice-info space-y-1">
                    <p className="text-xs font-medium flex flex-wrap items-center gap-2">
                      <span>
                        Stage: <strong>{socraticHint.stage.replace(/_/g, ' ')}</strong> · {socraticHint.hint_label}
                        {!socraticHint.reveals_answer ? ' (final answer withheld)' : ''}
                      </span>
                      {!socraticHint.reveals_answer && (
                        <span className={`chip ${isVerifiedAi ? 'chip-ok' : 'chip-warn'}`}>
                          {sourceText}
                        </span>
                      )}
                    </p>
                    <p>{socraticHint.hint}</p>
                  </div>
                )
              })()}
              {quizEval && (
                <div role="status" aria-live="polite" className={`notice ${quizEval.is_correct ? 'notice-info' : 'notice-warn'} space-y-2`}>
                  <p className="font-semibold">
                    {quizEval.is_correct ? 'Correct' : 'Incorrect'} — Next step: {quizEval.next_action} (recommended mode: {quizEval.recommended_mode})
                  </p>
                  <p>{quizEval.feedback}</p>
                  {quizEval.recommended_mode === 'guided' && !quizEval.is_correct && (
                    <button type="button" className="btn btn-dark btn-sm"
                      onClick={() => applyRecommendedStrategy('guided', `Give me a hint to solve this without telling the final answer: ${quizQ.prompt}`)}>
                      Get a guided hint
                    </button>
                  )}
                  {quizEval.recommended_mode === 'alternative' && !quizEval.is_correct && (
                    <button type="button" className="btn btn-dark btn-sm"
                      onClick={() => applyRecommendedStrategy('alternative', `Explain the concept behind this question in a different way: ${quizQ.prompt}`)}>
                      Explain another way
                    </button>
                  )}
                  {quizEval.is_correct && quizEval.recommended_mode === 'example' && (
                    <button type="button" className="btn btn-dark btn-sm"
                      onClick={() => applyRecommendedStrategy('example', `Give me another worked example related to: ${quizQ.prompt}`)}>
                      See another example
                    </button>
                  )}
                  {quizEval.is_correct && quizEval.recommended_mode === 'detailed' && (
                    <button type="button" className="btn btn-dark btn-sm"
                      onClick={() => applyRecommendedStrategy('detailed', `Explain the complete step-by-step reasoning for: ${quizQ.prompt}`)}>
                      Review detailed steps
                    </button>
                  )}
                  {quizEval.is_correct && quizEval.recommended_mode === 'exam' && (
                    <button type="button" className="btn btn-dark btn-sm"
                      onClick={() => applyRecommendedStrategy('exam', `How should I present this concept for a CBSE exam: ${quizQ.prompt}`)}>
                      Exam-style explanation
                    </button>
                  )}
                </div>
              )}
            </form>
          )}
        </section>
      )}
    </>
  )
}
