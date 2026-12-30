import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { PageHeading, useAnnounce } from '../lib/a11y'
import { api, ApiError, CLASS_LABEL } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useApi } from '../lib/useApi'
import type { Block, TopicDetail, User } from '../lib/types'
import { Breadcrumbs, ErrorMessage, Loading } from '../components/Status'
import { LessonBlock, blockHeading } from '../components/LessonBlocks'
import { ArrowLeft, ArrowRight, Check } from '../components/Icons'
import { cancelSpeech, pauseSpeech, resumeSpeech, speak, SPEECH_EVENT, usePageCommands, useVoice, useVoiceContext } from '../lib/voice/VoiceProvider'
import { say, type VoiceLang } from '../lib/voice/messages'
import { reply } from '../lib/voice/replies'
import { clearLessonPositionBackup, readLessonPositionBackup, saveLessonPositionBackup } from '../lib/lessonPositionBackup'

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
      return playerRef.current === 'idle' ? narrateSection(next) : later(() => play(next))
    },
    previous_section: () => {
      if (!data) return reply('lesson_loading', voiceLanguage)
      const previous = Math.max(sectionRef.current - 1, -1)
      if (previous === sectionRef.current) return reply('lesson_beginning', voiceLanguage)
      return playerRef.current === 'idle' ? narrateSection(previous) : later(() => play(previous))
    },
    repeat: () => (playerRef.current === 'idle' ? narrateSection(sectionRef.current) : later(() => play(sectionRef.current))),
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
