import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { PageHeading, useAnnounce } from '../lib/a11y'
import { api, ApiError, CLASS_LABEL } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useApi } from '../lib/useApi'
import type { Block, TopicDetail, User } from '../lib/types'
import { Breadcrumbs, ErrorMessage, Loading } from '../components/Status'
import { LessonBlock, blockHeading } from '../components/LessonBlocks'
import { OfflinePracticePanel } from '../components/OfflinePracticePanel'
import { ArrowLeft, ArrowRight, Check } from '../components/Icons'
import { cancelSpeech, pauseSpeech, resumeSpeech, speak, SPEECH_EVENT, useDiagramCommands, usePageCommands, useVoice, useVoiceContext } from '../lib/voice/VoiceProvider'
import { say, type VoiceLang } from '../lib/voice/messages'
import { reply } from '../lib/voice/replies'
import { emitWorkflowStepComplete } from '../lib/voice/workflow'
import { clearLessonPositionBackup, readLessonPositionBackup, saveLessonPositionBackup } from '../lib/lessonPositionBackup'
import {
  getOfflineLesson,
  getOfflineNote,
  getOfflineStorageUsageBytes,
  listOfflineBookmarks,
  removeOfflineLesson,
  saveOfflineLessonSafe,
  saveOfflineNote,
  toggleOfflineBookmark,
  type OfflineLesson,
} from '../lib/offline'
import {
  analyzeGraph,
  compareGraphs,
  describeAxes,
  describeExtrema,
  describeIncreasingDecreasing,
  describeIntersections,
  describeInterval,
  describePoint,
  describeSlopeAtIndex,
  describeValueAtX,
  explainGraphStructured,
  type GraphAnalysis,
  type GraphBlock,
} from '../lib/voice/graphAnalysis'
import {
  MathExpressionNavigator,
  type EquationBlock,
  type StructureRole,
} from '../lib/voice/mathExpression'
import { labStorageKey, OhmsLawLab } from '../lib/voice/ohmsLawLab'
import { OhmsLawLabPanel } from '../components/OhmsLawLabPanel'
import { DiagramExplorerPanel } from '../components/DiagramExplorerPanel'
import { KinematicsExplorerPanel } from '../components/KinematicsExplorerPanel'
import { getDiagramForTopic } from '../lib/voice/diagramData'
import { getStemLinksForTopic } from '../lib/stemLinks'
import { DiagramExplorer } from '../lib/voice/diagramExplorer'
import {
  getSavedSpeechRate,
  pauseLocalTts,
  pickLocalVoice,
  resumeLocalTts,
  saveSpeechRate,
  speakLocalText,
  stopLocalTts,
} from '../lib/voice/localTts'

const LANG_NAME: Record<string, string> = { en: 'English', hi: 'Hindi' }

function textForBlock(block: Block): string {
  switch (block.type) {
    case 'text': return [block.heading, ...block.paragraphs].join('. ')
    case 'definition': return `${block.term}. ${block.definition}`
    case 'equation': return [
      block.label, block.spoken, ...block.variables.map((v) => `${v.spoken}: ${v.meaning}${v.unit ? `, measured in ${v.unit}` : ''}`),
      block.explanation, block.conditions,
    ].filter(Boolean).join('. ')
    case 'graph': return [
      block.title, block.shape, `Horizontal axis: ${block.x_axis.label}, ${block.x_axis.unit}.`,
      `Vertical axis: ${block.y_axis.label}, ${block.y_axis.unit}.`, ...block.key_points, ...block.interpretation,
      block.data_table && `${block.data_table.columns.join(', ')}. ${block.data_table.rows.map((row) => row.join(', ')).join('. ')}`,
    ].filter(Boolean).join('. ')
    case 'worked_example': return [block.title, block.problem, ...block.steps, block.answer].join('. ')
    case 'table': return [
      block.caption, block.spoken_summary, block.columns.join(', '),
      ...block.rows.map((row) => row.join(', ')),
    ].join('. ')
    case 'matrix': return [block.name, block.spoken, ...block.rows.map((row) => row.join(', ')), block.note].filter(Boolean).join('. ')
    case 'key_points': return block.items.join('. ')
    case 'note': return `${block.kind.replace('_', ' ')}. ${block.body}`
  }
}

export default function TopicPage() {
  const { topicId } = useParams()
  const { user, setUser } = useAuth()
  const voiceLanguage = (user?.voice_response_language ?? 'en') as VoiceLang
  const announce = useAnnounce()
  const { tell, sessionActive } = useVoice()
  const [lang, setLang] = useState<string>(user?.content_language ?? 'en')
  const { data, error, loading } = useApi<TopicDetail>(`/api/topics/${topicId}?lang=${lang}`)
  const [status, setStatus] = useState<TopicDetail['lesson_status']>(null)
  const [saving, setSaving] = useState(false)
  const [savedOffline, setSavedOffline] = useState<OfflineLesson | null>(() =>
    user && topicId ? getOfflineLesson(user.id, Number(topicId)) : null,
  )
  const [offlineNoteText, setOfflineNoteText] = useState<string>(() =>
    user && topicId ? (getOfflineNote(user.id, Number(topicId))?.text ?? '') : '',
  )
  const [bookmarked, setBookmarked] = useState<boolean>(() =>
    user && topicId ? listOfflineBookmarks(user.id).some((b) => b.topic_id === Number(topicId)) : false,
  )
  const [speechRate, setSpeechRate] = useState<number>(() => getSavedSpeechRate())
  const [ttsStatus, setTtsStatus] = useState<string>('')
  const [hasLocalVoice, setHasLocalVoice] = useState<boolean>(() => Boolean(pickLocalVoice('en')))
  useEffect(() => {
    const refreshVoices = () => setHasLocalVoice(Boolean(pickLocalVoice('en')))
    const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined
    synth?.addEventListener?.('voiceschanged', refreshVoices)
    refreshVoices()
    return () => synth?.removeEventListener?.('voiceschanged', refreshVoices)
  }, [])
  useEffect(() => {
    setSavedOffline(user && topicId ? getOfflineLesson(user.id, Number(topicId)) : null)
    setOfflineNoteText(user && topicId ? (getOfflineNote(user.id, Number(topicId))?.text ?? '') : '')
    setBookmarked(user && topicId ? listOfflineBookmarks(user.id).some((b) => b.topic_id === Number(topicId)) : false)
  }, [user, topicId])
  const sectionRef = useRef(-1)
  const positionSaveRef = useRef<Promise<void>>(Promise.resolve())

  const navigate = useNavigate()
  const saveLessonPosition = useCallback((topicId: number, sectionIndex: number) => {
    const userId = user?.id
    if (userId !== undefined) saveLessonPositionBackup(userId, topicId, sectionIndex)
    positionSaveRef.current = positionSaveRef.current.then(async () => {
      await api.put<{ topic_id: number; section_index: number }>(`/api/progress/topics/${topicId}/lesson-position`, { section_index: sectionIndex })
      if (userId !== undefined) {
        const pending = readLessonPositionBackup(userId, topicId)
        // An older queued write must not erase a newer locally backed-up position.
        if (pending?.section_index === sectionIndex) clearLessonPositionBackup(userId, topicId)
      }
    }).catch((e: unknown) => {
      const message = e instanceof ApiError ? e.message : 'Could not save your lesson position. Your device has kept a recovery copy when local storage is available.'
      announce(message, 'assertive')
      if (!tell(message, false)) speak(message, (user?.voice_response_language ?? 'en') as VoiceLang)
    })
  }, [user?.id, user?.voice_response_language, announce, tell])

  function narrateSection(index: number) {
    if (!data) return reply('lesson_loading', voiceLanguage)
    const sectionIndex = Math.max(-1, Math.min(index, data.lesson.body.sections.length - 1))
    sectionRef.current = sectionIndex
    setSectionIndex(sectionIndex)
    const text = sectionIndex < 0
      ? `${reply('lesson_overview', voiceLanguage, data.title)} ${data.lesson.body.summary}. ${data.lesson.body.learning_objectives.map((o: string) => o).join('. ')}`
      : `${reply('lesson_section', voiceLanguage, sectionIndex + 1, data.lesson.body.sections.length, blockHeading(data.lesson.body.sections[sectionIndex]))} ${textForBlock(data.lesson.body.sections[sectionIndex])}`
    saveLessonPosition(data.id, sectionIndex)
    return text
  }

  // Continuous lesson narration: speaks one section at a time and moves on automatically. Between sections
  // the microphone (if a voice session is on) gets a short listening gap so "pause" or "stop" can be heard;
  // while SAARTHI is speaking the microphone is held so it never hears its own voice.
  const [player, setPlayer] = useState<'idle' | 'playing' | 'paused'>('idle')
  const [sectionIndex, setSectionIndex] = useState(-1)
  useVoiceContext({
    page: 'lesson',
    class_level: data?.class_level,
    subject: data?.subject_slug,
    chapter_title: data?.chapter_title,
    topic_id: data?.id,
    topic_title: data?.title,
    section_index: sectionIndex,
    section_heading: data && sectionIndex >= 0 ? blockHeading(data.lesson.body.sections[sectionIndex]) : undefined,
  })
  const playerRef = useRef<'idle' | 'playing' | 'paused'>('idle')
  const gapTimer = useRef<number | undefined>(undefined)
  // True once the current section has been spoken to the end (so "resume" moves on instead of repeating it).
  const sectionDoneRef = useRef(false)
  const setPlayerState = (next: 'idle' | 'playing' | 'paused') => { playerRef.current = next; setPlayer(next) }

  function play(index: number) {
    if (!data) return
    window.clearTimeout(gapTimer.current)
    const last = data.lesson.body.sections.length - 1
    const text = narrateSection(index)
    setPlayerState('playing')
    sectionDoneRef.current = false
    const spoke = tell(text, true, () => {
      sectionDoneRef.current = true
      if (playerRef.current !== 'playing') return
      if (sectionRef.current >= last) {
        setPlayerState('idle')
        const end = reply('lesson_end', voiceLanguage, data.title)
        announce(end)
        tell(end, true)
        return
      }
      gapTimer.current = window.setTimeout(() => {
        if (playerRef.current === 'playing') play(sectionRef.current + 1)
      }, sessionActive() ? 2500 : 400)
    })
    if (!spoke) {
      // No speech synthesis: the section text went to the live region; do not auto-advance and flood it.
      setPlayerState('idle')
    }
  }
  function pausePlayer() {
    window.clearTimeout(gapTimer.current)
    if (!pauseSpeech()) setPlayerState('paused')
  }
  function continuePlayer() {
    if (resumeSpeech()) { setPlayerState('playing'); return }
    const last = data ? data.lesson.body.sections.length - 1 : -1
    play(sectionDoneRef.current && sectionRef.current < last ? sectionRef.current + 1 : sectionRef.current)
  }
  function stopPlayer() {
    window.clearTimeout(gapTimer.current)
    setPlayerState('idle')
    cancelSpeech()
  }
  useEffect(() => {
    function onSpeech(e: Event) {
      const state = (e as CustomEvent<{ state: string }>).detail?.state
      if (playerRef.current === 'idle') return
      if (state === 'paused') { window.clearTimeout(gapTimer.current); setPlayerState('paused') }
      else if (state === 'resumed') setPlayerState('playing')
      else if (state === 'stopped' || state === 'superseded') { window.clearTimeout(gapTimer.current); setPlayerState('idle') }
    }
    window.addEventListener(SPEECH_EVENT, onSpeech)
    return () => {
      window.removeEventListener(SPEECH_EVENT, onSpeech)
      window.clearTimeout(gapTimer.current)
      if (playerRef.current !== 'idle') { playerRef.current = 'idle'; cancelSpeech() }
    }
  }, [])
  const later = (fn: () => void) => { window.setTimeout(fn, 0); return '' }
  const graphPointRef = useRef(0)
  const lastGraphReplyRef = useRef('')
  const mathNavRef = useRef<MathExpressionNavigator | null>(null)
  const lastMathReplyRef = useRef('')
  const labRef = useRef<OhmsLawLab | null>(null)
  if (!labRef.current) labRef.current = new OhmsLawLab()
  const lastLabReplyRef = useRef('')
  const lab = labRef.current
  useEffect(() => {
    if (!topicId) return
    lab.attachStorage(labStorageKey(user?.id, topicId))
    const snap = lab.getSnapshot()
    if (snap.lastMessage) lastLabReplyRef.current = snap.lastMessage
  }, [lab, topicId, user?.id])
  const parseLabArg = (arg?: string): { num: number; lang: VoiceLang } => {
    const [rawNum, rawLang] = (arg ?? '').split(':')
    const lang = (rawLang === 'hi' || rawLang === 'hinglish' || rawLang === 'mr' ? rawLang : voiceLanguage) as VoiceLang
    return { num: Number(rawNum), lang }
  }
  const labLangArg = (arg?: string): VoiceLang =>
    (arg === 'hi' || arg === 'hinglish' || arg === 'mr' || arg === 'en' ? arg : voiceLanguage) as VoiceLang
  const labReply = (msg: string) => {
    lastGraphReplyRef.current = ''
    lastMathReplyRef.current = ''
    lastLabReplyRef.current = msg
    return msg
  }
  const showOhmsLab = Boolean(data && (/ohm|current electricity/i.test(data.title) || /ohm|current electricity/i.test(data.chapter_title)))
  const diagramDef = getDiagramForTopic(data?.title) ?? getDiagramForTopic(data?.chapter_title)
  const diagramExplorerRef = useRef<DiagramExplorer | null>(null)
  if (diagramDef && diagramExplorerRef.current?.diagram.id !== diagramDef.id) {
    diagramExplorerRef.current = new DiagramExplorer(diagramDef)
  } else if (!diagramDef) {
    diagramExplorerRef.current = null
  }
  useDiagramCommands(diagramExplorerRef.current)
  const graphItems = (data?.lesson.body.sections ?? [])
    .map((block, secIdx) => ({ block, secIdx }))
    .filter((item): item is { block: GraphBlock; secIdx: number } => item.block.type === 'graph')
  const equationItems = (data?.lesson.body.sections ?? [])
    .map((block, secIdx) => ({ block, secIdx }))
    .filter((item): item is { block: EquationBlock; secIdx: number } => item.block.type === 'equation')

  const getActiveGraph = (): { analysis: GraphAnalysis; index: number } | null => {
    if (!graphItems.length) return null
    const exact = graphItems.findIndex((g) => g.secIdx === sectionRef.current)
    const idx = exact >= 0 ? exact : 0
    return { analysis: analyzeGraph(graphItems[idx].block), index: idx }
  }
  const graphReply = (msg: string) => {
    lastMathReplyRef.current = ''
    lastGraphReplyRef.current = msg
    return msg
  }
  const noGraphMsg = () => 'There are no graphs in this lesson yet.'

  const getActiveMathNav = (): MathExpressionNavigator | null => {
    if (!equationItems.length) return null
    const exact = equationItems.findIndex((e) => e.secIdx === sectionRef.current)
    const target = equationItems[exact >= 0 ? exact : 0].block
    if (!mathNavRef.current || mathNavRef.current.label !== target.label || mathNavRef.current.raw !== target.notation) {
      mathNavRef.current = new MathExpressionNavigator(target)
    }
    return mathNavRef.current
  }
  const mathReply = (msg: string) => {
    lastGraphReplyRef.current = ''
    lastMathReplyRef.current = msg
    return msg
  }
  const noMathMsg = () => 'There are no equations in this lesson yet.'

  usePageCommands({
    next_topic: () => { if (!data?.next_topic) return reply('last_topic', voiceLanguage); navigate(`/topics/${data.next_topic.id}`); return say('opening', voiceLanguage, data.next_topic.title) },
    previous_topic: () => { if (!data?.previous_topic) return reply('first_topic', voiceLanguage); navigate(`/topics/${data.previous_topic.id}`); return say('opening', voiceLanguage, data.previous_topic.title) },
    // Started after the command reply is handled, so the player (not the command) owns the microphone hold.
    start_lesson: () => (data ? later(() => play(-1)) : reply('lesson_loading', voiceLanguage)),
    resume_lesson: () => (data ? later(() => (playerRef.current === 'paused' ? continuePlayer() : play(sectionRef.current))) : reply('lesson_loading', voiceLanguage)),
    next_section: () => {
      if (!data) return reply('lesson_loading', voiceLanguage)
      const next = Math.min(sectionRef.current + 1, data.lesson.body.sections.length - 1)
      if (next === sectionRef.current) return reply('last_section', voiceLanguage)
      graphPointRef.current = 0
      lastGraphReplyRef.current = ''
      lastMathReplyRef.current = ''
      return playerRef.current === 'idle' ? narrateSection(next) : later(() => play(next))
    },
    previous_section: () => {
      if (!data) return reply('lesson_loading', voiceLanguage)
      const previous = Math.max(sectionRef.current - 1, -1)
      if (previous === sectionRef.current) return reply('lesson_beginning', voiceLanguage)
      graphPointRef.current = 0
      lastGraphReplyRef.current = ''
      lastMathReplyRef.current = ''
      return playerRef.current === 'idle' ? narrateSection(previous) : later(() => play(previous))
    },
    repeat: () => {
      if (lastLabReplyRef.current && playerRef.current === 'idle') return lastLabReplyRef.current
      if (lastMathReplyRef.current && playerRef.current === 'idle') return lastMathReplyRef.current
      if (lastGraphReplyRef.current && playerRef.current === 'idle') return lastGraphReplyRef.current
      return playerRef.current === 'idle' ? narrateSection(sectionRef.current) : later(() => play(sectionRef.current))
    },
    lab_start: (arg) => labReply(lab.start(labLangArg(arg))),
    lab_components: (arg) => labReply(lab.describeComponents(labLangArg(arg))),
    lab_set_voltage: (arg) => {
      const { num, lang } = parseLabArg(arg)
      return labReply(lab.setVoltage(num, lang))
    },
    lab_scale_voltage: (arg) => {
      const { num, lang } = parseLabArg(arg)
      return labReply(lab.scaleVoltage(num, lang))
    },
    lab_set_resistance: (arg) => {
      const { num, lang } = parseLabArg(arg)
      return labReply(lab.setResistance(num, lang))
    },
    lab_scale_resistance: (arg) => {
      const { num, lang } = parseLabArg(arg)
      return labReply(lab.scaleResistance(num, lang))
    },
    lab_current: (arg) => labReply(lab.currentStatus(labLangArg(arg))),
    lab_compare: (arg) => labReply(lab.compare(labLangArg(arg))),
    lab_explain_why: (arg) => labReply(lab.explainWhy(labLangArg(arg))),
    lab_repeat: (arg) => labReply(lab.reset(labLangArg(arg))),
    lab_quiz: (arg) => labReply(lab.startQuiz(labLangArg(arg))),
    lab_pause: () => (lab.getSnapshot().status === 'active' ? labReply(lab.pause(voiceLanguage)) : undefined),
    lab_resume: () => (lab.getSnapshot().status === 'paused' ? labReply(lab.resume(voiceLanguage)) : undefined),
    math_read_all: () => {
      const nav = getActiveMathNav()
      return nav ? mathReply(nav.readWhole()) : noMathMsg()
    },
    math_read_current: () => {
      const nav = getActiveMathNav()
      return nav ? mathReply(nav.readCurrent()) : noMathMsg()
    },
    math_explain_current: () => {
      const nav = getActiveMathNav()
      return nav ? mathReply(nav.explainCurrent()) : noMathMsg()
    },
    math_where_am_i: () => {
      const nav = getActiveMathNav()
      return nav ? mathReply(nav.whereAmI()) : noMathMsg()
    },
    math_enter_role: (role) => {
      const nav = getActiveMathNav()
      if (!nav) return noMathMsg()
      if (role !== 'numerator' && role !== 'denominator' && role !== 'exponent' && role !== 'subscript' && role !== 'root') {
        return mathReply('Please specify numerator, denominator, exponent, subscript, or root.')
      }
      return mathReply(nav.enterByRole(role as StructureRole))
    },
    math_enter_inside: () => {
      const nav = getActiveMathNav()
      return nav ? mathReply(nav.enterInside()) : noMathMsg()
    },
    math_go_out: () => {
      const nav = getActiveMathNav()
      return nav ? mathReply(nav.goBack()) : noMathMsg()
    },
    math_next: () => {
      const nav = getActiveMathNav()
      return nav ? mathReply(nav.next()) : noMathMsg()
    },
    math_previous: () => {
      const nav = getActiveMathNav()
      return nav ? mathReply(nav.previous()) : noMathMsg()
    },
    math_reset: () => {
      const nav = getActiveMathNav()
      return nav ? mathReply(nav.reset()) : noMathMsg()
    },
    explain_graph: () => {
      const active = getActiveGraph()
      return active ? graphReply(explainGraphStructured(active.analysis, 'full')) : noGraphMsg()
    },
    graph_simple: () => {
      const active = getActiveGraph()
      return active ? graphReply(explainGraphStructured(active.analysis, 'simple')) : noGraphMsg()
    },
    graph_axes: () => {
      const active = getActiveGraph()
      return active ? graphReply(describeAxes(active.analysis)) : noGraphMsg()
    },
    graph_next_point: () => {
      const active = getActiveGraph()
      if (!active) return noGraphMsg()
      if (!active.analysis.supported) return graphReply(active.analysis.reason ?? noGraphMsg())
      const nextIdx = Math.min(graphPointRef.current + 1, active.analysis.points.length - 1)
      if (nextIdx === graphPointRef.current && active.analysis.points.length > 0 && lastGraphReplyRef.current.startsWith(`Point ${nextIdx + 1}`)) {
        return graphReply(`Already at the last point. ${describePoint(active.analysis, nextIdx)}`)
      }
      graphPointRef.current = nextIdx
      return graphReply(describePoint(active.analysis, nextIdx))
    },
    graph_prev_point: () => {
      const active = getActiveGraph()
      if (!active) return noGraphMsg()
      if (!active.analysis.supported) return graphReply(active.analysis.reason ?? noGraphMsg())
      const prevIdx = Math.max(graphPointRef.current - 1, 0)
      graphPointRef.current = prevIdx
      return graphReply(describePoint(active.analysis, prevIdx))
    },
    graph_start_point: () => {
      const active = getActiveGraph()
      if (!active) return noGraphMsg()
      graphPointRef.current = 0
      return graphReply(describePoint(active.analysis, 0))
    },
    graph_interval: (arg) => {
      const active = getActiveGraph()
      if (!active) return noGraphMsg()
      const [a, b] = (arg ?? '').split(':').map(Number)
      if (!Number.isFinite(a) || !Number.isFinite(b)) return graphReply('Please specify two numbers, for example: between 2 and 5.')
      return graphReply(describeInterval(active.analysis, a, b))
    },
    graph_value_at: (arg) => {
      const active = getActiveGraph()
      if (!active) return noGraphMsg()
      const x = Number(arg)
      if (!Number.isFinite(x)) return graphReply('Please specify a number, for example: value at 3.')
      return graphReply(describeValueAtX(active.analysis, x))
    },
    graph_increasing: () => {
      const active = getActiveGraph()
      return active ? graphReply(describeIncreasingDecreasing(active.analysis)) : noGraphMsg()
    },
    graph_extrema: () => {
      const active = getActiveGraph()
      return active ? graphReply(describeExtrema(active.analysis)) : noGraphMsg()
    },
    graph_slope: () => {
      const active = getActiveGraph()
      return active ? graphReply(describeSlopeAtIndex(active.analysis, graphPointRef.current)) : noGraphMsg()
    },
    graph_intersection: () => {
      const active = getActiveGraph()
      if (!active) return noGraphMsg()
      const other = graphItems.length >= 2 ? analyzeGraph(graphItems[(active.index + 1) % graphItems.length].block) : undefined
      return graphReply(describeIntersections(active.analysis, other))
    },
    graph_compare: () => {
      if (graphItems.length < 2) return graphReply('This lesson needs at least two graphs to compare them.')
      return graphReply(compareGraphs(analyzeGraph(graphItems[0].block), analyzeGraph(graphItems[1].block)))
    },
    mark_complete: () => {
      if (!data) return reply('lesson_loading', voiceLanguage)
      if (status === 'completed') return reply('already_completed', voiceLanguage, data.title)
      if (saving) return reply('saving_progress', voiceLanguage)
      void markComplete()
      return reply('marking_complete', voiceLanguage, data.title)
    },
    help: () => say('lesson_help', (user?.voice_response_language ?? 'en') as VoiceLang),
  })

  useEffect(() => {
    setStatus(data?.lesson_status ?? null)
    if (!data) return
    const serverPosition = Math.max(-1, Math.min(data.lesson_section ?? -1, data.lesson.body.sections.length - 1))
    const backup = user?.id === undefined ? null : readLessonPositionBackup(user.id, data.id)
    const backupPosition = backup && backup.section_index >= -1
      && backup.section_index < data.lesson.body.sections.length ? backup.section_index : null
    sectionRef.current = backupPosition ?? serverPosition
    setSectionIndex(sectionRef.current)
    if (backupPosition !== null) saveLessonPosition(data.id, backupPosition)
  }, [data, user?.id, saveLessonPosition])
  useEffect(() => {
    if (!data || user?.id === undefined) return
    const retryPendingPosition = () => {
      const backup = readLessonPositionBackup(user.id, data.id)
      if (backup && backup.section_index >= -1 && backup.section_index < data.lesson.body.sections.length) {
        saveLessonPosition(data.id, backup.section_index)
      }
    }
    window.addEventListener('online', retryPendingPosition)
    return () => window.removeEventListener('online', retryPendingPosition)
  }, [data, user?.id, saveLessonPosition])
  useEffect(() => {
    if (data?.language_fallback) announce(`A reviewed ${LANG_NAME[data.requested_language]} version of this lesson is not available yet. Showing English.`)
  }, [data, announce])

  async function changeLanguage(next: string) {
    setLang(next)
    try {
      setUser(await api.patch<User>('/api/auth/me', { content_language: next }))
    } catch (e) {
      const message = e instanceof ApiError ? e.message : 'Could not save your lesson language preference.'
      announce(message, 'assertive')
      if (!tell(message, false)) speak(message, (user?.voice_response_language ?? 'en') as VoiceLang)
    }
  }

  async function markComplete() {
    if (!data || saving) return
    setSaving(true)
    try {
      await api.post(`/api/progress/topics/${data.id}/complete`)
      setStatus('completed')
      window.setTimeout(() => document.getElementById('progress-status')?.focus(), 0)
      const msg = reply('marked_complete', voiceLanguage, data.title)
      announce(msg)
      tell(msg)
      emitWorkflowStepComplete('open_topic', data.id)
    } catch (e) {
      announce(e instanceof ApiError ? e.message : 'Could not save progress.', 'assertive')
    } finally {
      setSaving(false)
    }
  }

  function jumpTo(e: React.MouseEvent, id: string) {
    e.preventDefault() // hash routes in the preview: never change the URL hash
    const el = document.getElementById(id)
    if (!el) return
    el.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })
    el.focus({ preventScroll: true })
  }

  if (loading && !data) return <Loading what="lesson" />
  if ((error || !data) && savedOffline) {
    return (
      <article className="max-w-3xl space-y-4">
        <PageHeading title={savedOffline.topic_title} eyebrow={`${savedOffline.subject_name} · ${savedOffline.chapter_title}`}>
          {savedOffline.topic_title}
        </PageHeading>
        <p role="status" aria-live="polite" className="notice notice-warn">
          Viewing saved offline copy (last saved {new Date(savedOffline.saved_at).toLocaleString()}). Live Gemini AI Teacher and cloud speech recognition require connectivity; keyboard and screen-reader controls work offline.
        </p>
        <section aria-label="Offline narration controls" className="atlas-panel p-4 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                const fullText = [savedOffline.topic_title, savedOffline.summary, ...savedOffline.sections.map((s) => `${s.heading}. ${s.text}`)].join('. ')
                const res = speakLocalText(fullText, {
                  rate: speechRate,
                  lang: 'en',
                  onEnd: () => setTtsStatus('Finished reading offline lesson.'),
                })
                const msg = res.ok ? `Reading offline lesson with local voice ${res.voiceName}.` : res.reason
                setTtsStatus(msg)
                announce(msg)
              }}
            >
              Read lesson aloud
            </button>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => { pauseLocalTts(); setTtsStatus('Narration paused.'); announce('Narration paused.') }}>
              Pause
            </button>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => { resumeLocalTts(); setTtsStatus('Narration resumed.'); announce('Narration resumed.') }}>
              Resume
            </button>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => { stopLocalTts(); setTtsStatus('Narration stopped.'); announce('Narration stopped.') }}>
              Stop
            </button>
            <label htmlFor="offline-tts-rate" className="text-sm font-medium ml-2">Speed</label>
            <select
              id="offline-tts-rate"
              className="field !w-auto !py-1"
              value={String(speechRate)}
              onChange={(e) => {
                const next = saveSpeechRate(Number(e.target.value))
                setSpeechRate(next)
                announce(`Speaking speed set to ${next} times.`)
              }}
            >
              <option value="0.75">0.75×</option>
              <option value="1">1×</option>
              <option value="1.25">1.25×</option>
              <option value="1.5">1.5×</option>
            </select>
          </div>
          <p role="status" aria-live="polite" className="hint">
            {ttsStatus || (hasLocalVoice
              ? 'Local offline voice detected on this device.'
              : 'No local offline voice detected; use your screen reader (NVDA, JAWS, or VoiceOver) to read this lesson.')}
          </p>
        </section>
        <p className="font-medium">{savedOffline.summary}</p>
        {savedOffline.sections.map((sec, idx) => (
          <section key={idx} className="card-soft p-4">
            <h2 className="h3">{sec.heading}</h2>
            <p className="whitespace-pre-line">{sec.text}</p>
          </section>
        ))}
        {user && savedOffline.practice_questions && savedOffline.practice_questions.length > 0 && (
          <OfflinePracticePanel
            userId={user.id}
            topicId={savedOffline.topic_id}
            questions={savedOffline.practice_questions}
          />
        )}
        {user && (
          <section aria-labelledby="offline-notes-heading" className="atlas-panel p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="offline-notes-heading" className="h3 !mb-0">Local study notes</h2>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => {
                  const next = toggleOfflineBookmark(user.id, savedOffline.topic_id, savedOffline.topic_title)
                  setBookmarked(next)
                  announce(next ? 'Lesson bookmarked locally.' : 'Bookmark removed.')
                }}
              >
                {bookmarked ? 'Bookmarked (remove)' : 'Bookmark lesson'}
              </button>
            </div>
            <label htmlFor="offline-note-area" className="sr-only">Study notes for {savedOffline.topic_title}</label>
            <textarea
              id="offline-note-area"
              className="field min-h-[5rem]"
              value={offlineNoteText}
              onChange={(e) => {
                setOfflineNoteText(e.target.value)
                saveOfflineNote(user.id, savedOffline.topic_id, e.target.value)
              }}
              placeholder="Write local notes for this lesson (saved on this device)."
            />
          </section>
        )}
      </article>
    )
  }
  if (error || !data) return <ErrorMessage error={error!} />
  const body = data.lesson.body
  const subjectLabel = `${CLASS_LABEL[data.class_level]} ${data.subject_name}`

  return (
    <>
      <Breadcrumbs
        items={[
          { label: 'Dashboard', to: '/' },
          { label: subjectLabel, to: `/class/${data.class_level}/${data.subject_slug}` },
          { label: data.chapter_title, to: `/chapters/${data.chapter_id}` },
          { label: data.title },
        ]}
      />
      <PageHeading title={data.title} eyebrow={`${subjectLabel} · ${data.chapter_title}`}>
        Topic {data.order}: {data.title}
      </PageHeading>

      <nav aria-label="Lesson tools" className="mb-8">
        <ul className="flex flex-wrap gap-3">
          {data.practice_count > 0 && <li><Link className="btn btn-primary btn-sm" to={`/topics/${data.id}/practice`}>Practice questions ({data.practice_count})</Link></li>}
          {data.assessment_count > 0 && <li><Link className="btn btn-outline btn-sm" to={`/topics/${data.id}/assessment`}>Take the assessment ({data.assessment_count} questions)</Link></li>}
          <li><Link className="btn btn-outline btn-sm" to={`/topics/${data.id}/ask`}>Ask the AI Teacher about this topic</Link></li>
          <li><Link className="btn btn-outline btn-sm" to={`/topics/${data.id}/formats`}>Braille file and tactile diagrams</Link></li>
        </ul>
      </nav>

      {showOhmsLab && <OhmsLawLabPanel lab={lab} />}
      {data.subject_slug === 'physics' && /motion in a straight line|position|velocity|acceleration|kinematics|motion graph/i.test(`${data.chapter_title} ${data.title}`) && (
        <KinematicsExplorerPanel />
      )}
      {(() => {
        const stemLinks = getStemLinksForTopic(data.subject_slug, data.chapter_title, data.title)
        if (stemLinks.length === 0) return null
        return (
          <section aria-labelledby="topic-stem-heading" className="mb-8 card-soft p-4 sm:p-5">
            <h2 id="topic-stem-heading" className="h3 !mb-2">Explore interactively with STEM Lab</h2>
            <p className="hint mb-3">Open a deterministic solver pre-linked to this approved topic. Viewing a solution never counts as mastery.</p>
            <ul className="flex flex-wrap gap-2">
              {stemLinks.map((lnk) => (
                <li key={lnk.type}>
                  <Link
                    className="btn btn-outline btn-sm"
                    to={`/stem?${new URLSearchParams({ type: lnk.type, topic_id: String(data.id), topic: data.title }).toString()}`}
                  >
                    {lnk.label}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )
      })()}
      {diagramExplorerRef.current && (
        <DiagramExplorerPanel
          explorer={diagramExplorerRef.current}
          onSpeak={(msg) => {
            announce(msg)
            tell(msg)
          }}
        />
      )}

      <section aria-labelledby="listen-heading" className="mb-8 card-soft p-4 sm:p-5">
        <h2 id="listen-heading" className="h3 !mb-2">Listen to this lesson</h2>
        <p id="listen-position" className="hint mb-3">
          {player === 'playing' ? 'Playing' : player === 'paused' ? 'Paused at' : sectionIndex >= 0 ? 'Saved position:' : 'Starts at'}{' '}
          {sectionIndex < 0 ? 'Overview' : `section ${sectionIndex + 1} of ${body.sections.length}, ${blockHeading(body.sections[sectionIndex])}`}.
          {' '}Voice: say start lesson, pause, resume, repeat, next section, previous section or stop. Escape also stops speech.
        </p>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Lesson narration controls" aria-describedby="listen-position">
          {/* Buttons stay mounted and change label, so keyboard and screen-reader focus is never lost. */}
          <button type="button" className="btn btn-primary btn-sm"
            onClick={() => (player === 'idle' ? play(-1) : player === 'playing' ? pausePlayer() : continuePlayer())}>
            {player === 'idle' ? 'Play from the start' : player === 'playing' ? 'Pause' : 'Continue'}
          </button>
          <button type="button" className="btn btn-outline btn-sm" aria-disabled={player === 'playing'}
            onClick={() => { if (player !== 'playing') play(sectionIndex) }}>
            {sectionIndex >= 0 ? `Resume from section ${sectionIndex + 1}` : 'Resume from the overview'}
          </button>
          <button type="button" className="btn btn-outline btn-sm" aria-disabled={sectionIndex < 0}
            onClick={() => { if (sectionIndex >= 0) play(sectionIndex - 1) }}>Previous section</button>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => play(sectionIndex)}>Repeat section</button>
          <button type="button" className="btn btn-outline btn-sm" aria-disabled={sectionIndex >= body.sections.length - 1}
            onClick={() => { if (sectionIndex < body.sections.length - 1) play(sectionIndex + 1) }}>Next section</button>
          <button type="button" className="btn btn-outline btn-sm" aria-disabled={player === 'idle'}
            onClick={() => { if (player !== 'idle') stopPlayer() }}>Stop</button>
        </div>
      </section>

      <div className={`subject-${data.subject_slug} grid gap-10 lg:grid-cols-[15rem_minmax(0,1fr)]`}>
        <aside className="lg:sticky lg:top-6 lg:self-start space-y-5">
          <fieldset className="card-soft p-4">
            <legend className="eyebrow px-1">Lesson language</legend>
            <div className="flex flex-col gap-2 mt-1">
              {['en', 'hi'].map((l) => (
                <label key={l} className="option !py-2">
                  <input type="radio" name="lesson-lang" value={l} checked={lang === l} onChange={() => changeLanguage(l)} />
                  <span>
                    {LANG_NAME[l]}
                    {!data.available_languages.includes(l) && ' (not yet reviewed)'}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <nav aria-label="On this page" className="hidden lg:block">
            <p className="eyebrow mb-2" aria-hidden="true">On this page</p>
            <ol className="space-y-1 text-sm border-l-[1.5px] border-[var(--line-soft)]">
              {[{ id: 'overview-heading', label: 'Overview' }, ...body.sections.map((b, i) => ({ id: `block-${i}`, label: blockHeading(b) }))].map((o) => (
                <li key={o.id}>
                  <a href={`#${o.id}`} onClick={(e) => jumpTo(e, o.id)}
                    className="block -ml-[1.5px] border-l-[3px] border-transparent pl-3 py-1 no-underline text-muted hover:text-[var(--ink)] hover:border-[var(--accent)]">
                    {o.label}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
        </aside>

        <div className="min-w-0 max-w-[46rem]">
          {data.language_fallback && (
            <p className="notice notice-warn mb-6">
              A reviewed {LANG_NAME[data.requested_language]} version of this lesson is not available yet. Showing the approved English lesson.
            </p>
          )}

          <article lang={data.lesson.language} aria-label={`Lesson: ${data.title}`}>
            <section aria-labelledby="overview-heading" className="mb-8 atlas-panel p-5 sm:p-7" data-reveal>
              <h2 id="overview-heading" tabIndex={-1} className="h2 scroll-mt-6">Overview</h2>
              <p className="mb-4 text-lg">{body.summary}</p>
              <h3 className="h3">What you will learn</h3>
              <ul className="space-y-2">{body.learning_objectives.map((o, i) => (
                <li key={i} className="flex gap-3"><Check className="mt-1 shrink-0 text-[var(--accent-text)]" /><span>{o}</span></li>
              ))}</ul>
            </section>
            <section aria-labelledby="content-heading">
              <h2 id="content-heading" className="display text-[clamp(1.7rem,3.4vw,2.4rem)] mb-2">Lesson</h2>
              {body.sections.map((b, i) => (
                <div key={i} data-reveal><LessonBlock block={b} id={`block-${i}`} /></div>
              ))}
            </section>
          </article>

          <section aria-labelledby="progress-heading" className={`my-10 card p-5 sm:p-7 ${status === 'completed' ? '!bg-[var(--ok-bg)]' : ''}`}>
            <h2 id="progress-heading" className="h2">Your progress on this topic</h2>
            <p id="progress-status" tabIndex={-1} className="mb-4 flex items-center gap-2">
              {status === 'completed' && <span aria-hidden="true" className="pop-in grid place-items-center w-7 h-7 rounded-full bg-[var(--ok)] text-[var(--bg)]"><Check size={16} /></span>}
              Status: {status === 'completed' ? 'Completed' : 'In progress'}.
            </p>
            {status !== 'completed' && (
              <button type="button" onClick={markComplete} aria-disabled={saving} data-busy={saving} className="btn btn-primary">
                {saving ? 'Saving…' : 'Mark this lesson as completed'}
              </button>
            )}
            {user && (
              <button
                type="button"
                className="btn btn-outline ml-0 sm:ml-3 mt-2 sm:mt-0"
                onClick={async () => {
                  if (savedOffline) {
                    removeOfflineLesson(user.id, data.id)
                    setSavedOffline(null)
                    announce(`Removed offline copy of ${data.title}.`)
                    return
                  }
                  try {
                    const pkg = await api.get<{
                      practice_questions: {
                        id: number
                        qtype: 'mcq' | 'numeric'
                        prompt: string
                        options?: { id: string; text: string }[] | null
                        unit?: string | null
                        correct_answer?: string
                        tolerance?: number
                      }[]
                    }>(`/api/topics/${data.id}/offline-package`)
                    const res = saveOfflineLessonSafe(user.id, {
                      topic_id: data.id,
                      topic_title: data.title,
                      chapter_title: data.chapter_title,
                      subject_name: data.subject_name,
                      summary: data.lesson.body.summary,
                      sections: data.lesson.body.sections.map((b) => ({
                        heading: blockHeading(b),
                        text: textForBlock(b),
                      })),
                      practice_questions: pkg.practice_questions ?? [],
                    })
                    if (!res.ok) {
                      announce(
                        res.reason === 'quota_exceeded'
                          ? 'Device storage is full. Remove an older offline lesson and try again.'
                          : 'Offline storage is unavailable in this browser.',
                        'assertive',
                      )
                      return
                    }
                    const kb = Math.max(1, Math.round(getOfflineStorageUsageBytes(user.id) / 1024))
                    setSavedOffline(res.entry)
                    announce(`Saved ${data.title} with ${res.entry.practice_questions?.length ?? 0} practice question(s) for offline study. Total offline storage: ${kb} KB.`)
                  } catch {
                    announce('Could not download the offline learning package. Any previously saved copy was preserved.', 'assertive')
                  }
                }}
              >
                {savedOffline ? 'Saved offline (remove)' : 'Save lesson offline'}
              </button>
            )}
          </section>

          {(data.practice_count > 0 || data.assessment_count > 0) && (
            <section aria-labelledby="next-steps-heading" className="my-10">
              <h2 id="next-steps-heading" className="h2">Check your understanding</h2>
              <ul className="grid gap-3 sm:grid-cols-3">
                {data.practice_count > 0 && <li><Link className="card lift block h-full p-4 no-underline font-semibold" to={`/topics/${data.id}/practice`}>Practise with {data.practice_count} questions and instant feedback</Link></li>}
                {data.assessment_count > 0 && <li><Link className="card lift block h-full p-4 no-underline font-semibold" to={`/topics/${data.id}/assessment`}>Take the {data.assessment_count}-question assessment</Link></li>}
                <li><Link className="card lift block h-full p-4 no-underline font-semibold" to={`/topics/${data.id}/ask`}>Ask the AI Teacher a question</Link></li>
              </ul>
            </section>
          )}

          <nav aria-label="Topic navigation" className="my-10">
            <ul className="grid gap-3 sm:grid-cols-2">
              <li>{data.previous_topic && (
                <Link className="card lift flex items-center gap-3 h-full p-4 no-underline" to={`/topics/${data.previous_topic.id}`}>
                  <ArrowLeft className="shrink-0" /><span>Previous topic: <strong>{data.previous_topic.title}</strong></span>
                </Link>
              )}</li>
              <li>
                {data.next_topic ? (
                  <Link className="card lift flex items-center justify-end gap-3 h-full p-4 no-underline text-right" to={`/topics/${data.next_topic.id}`}>
                    <span>Next topic: <strong>{data.next_topic.title}</strong></span><ArrowRight className="shrink-0" />
                  </Link>
                ) : (
                  <Link className="card lift flex items-center justify-end gap-3 h-full p-4 no-underline text-right" to={`/chapters/${data.chapter_id}`}>
                    <span>Back to chapter: <strong>{data.chapter_title}</strong></span><ArrowRight className="shrink-0" />
                  </Link>
                )}
              </li>
            </ul>
          </nav>

      <section aria-labelledby="sources-heading" className="my-10 card-soft p-5 text-muted text-sm">
        <h2 id="sources-heading" className="h3 text-ink">Sources and review</h2>
        <ul className="list-disc pl-6 mb-2">
          {data.lesson.sources.map((s, i) => (
            <li key={i}>
              {s.url ? <a href={s.url} target="_blank" rel="noreferrer">{s.title}<span className="sr-only"> (opens in a new tab)</span></a> : s.title}
              {s.publisher ? `, ${s.publisher}` : ''}. {s.detail}
            </li>
          ))}
        </ul>
        <p>Content version {data.lesson.version}, status {data.lesson.status}. {data.lesson.reviewed_by ? `Reviewed by ${data.lesson.reviewed_by}.` : ''}</p>
        {data.lesson.review_notes && <p>Review note: {data.lesson.review_notes}</p>}
      </section>
        </div>
      </div>
    </>
  )
}
