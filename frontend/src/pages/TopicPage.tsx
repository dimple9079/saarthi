import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { PageHeading, useAnnounce } from '../lib/a11y'
import { api, ApiError, CLASS_LABEL } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useApi } from '../lib/useApi'
import type { Block, TopicDetail, User } from '../lib/types'
import { Breadcrumbs, ErrorMessage, Loading } from '../components/Status'
import { LessonBlock, blockHeading } from '../components/LessonBlocks'
import { ArrowLeft, ArrowRight, Check } from '../components/Icons'
import { speak, usePageCommands, useVoice } from '../lib/voice/VoiceProvider'
import { say, type VoiceLang } from '../lib/voice/messages'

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
  const announce = useAnnounce()
  const { tell } = useVoice()
  const [lang, setLang] = useState<string>(user?.content_language ?? 'en')
  const { data, error, loading } = useApi<TopicDetail>(`/api/topics/${topicId}?lang=${lang}`)
  const [status, setStatus] = useState<TopicDetail['lesson_status']>(null)
  const [saving, setSaving] = useState(false)
  const sectionRef = useRef(-1)
  const positionSaveRef = useRef<Promise<void>>(Promise.resolve())

  const navigate = useNavigate()
  function saveLessonPosition(topicId: number, sectionIndex: number) {
    positionSaveRef.current = positionSaveRef.current.then(async () => {
      await api.put<{ topic_id: number; section_index: number }>(`/api/progress/topics/${topicId}/lesson-position`, { section_index: sectionIndex })
    }).catch((e: unknown) => {
      const message = e instanceof ApiError ? e.message : 'Could not save your lesson position.'
      announce(message, 'assertive')
      if (!tell(message, false)) speak(message, (user?.voice_response_language ?? 'en') as VoiceLang)
    })
  }

  function narrateSection(index: number) {
    if (!data) return 'The lesson is still loading.'
    const sectionIndex = Math.max(-1, Math.min(index, data.lesson.body.sections.length - 1))
    sectionRef.current = sectionIndex
    const text = sectionIndex < 0
      ? `${data.title}. Overview. ${data.lesson.body.summary}. ${data.lesson.body.learning_objectives.map((o: string) => o).join('. ')}`
      : `${blockHeading(data.lesson.body.sections[sectionIndex])}. ${textForBlock(data.lesson.body.sections[sectionIndex])}`
    saveLessonPosition(data.id, sectionIndex)
    return text
  }
  usePageCommands({
    next_topic: () => { if (!data?.next_topic) return 'This is the last topic in the chapter.'; navigate(`/topics/${data.next_topic.id}`); return `Opening ${data.next_topic.title}.` },
    previous_topic: () => { if (!data?.previous_topic) return 'This is the first topic in the chapter.'; navigate(`/topics/${data.previous_topic.id}`); return `Opening ${data.previous_topic.title}.` },
    start_lesson: () => narrateSection(-1),
    resume_lesson: () => narrateSection(sectionRef.current),
    next_section: () => {
      if (!data) return 'The lesson is still loading.'
      const next = Math.min(sectionRef.current + 1, data.lesson.body.sections.length - 1)
      return next === sectionRef.current ? 'This is the last section.' : narrateSection(next)
    },
    previous_section: () => {
      if (!data) return 'The lesson is still loading.'
      const previous = Math.max(sectionRef.current - 1, -1)
      return previous === sectionRef.current ? 'This is the beginning of the lesson.' : narrateSection(previous)
    },
    repeat: () => narrateSection(sectionRef.current),
    mark_complete: () => {
      if (!data) return 'The lesson is still loading.'
      if (status === 'completed') return `${data.title} is already marked as completed.`
      if (saving) return 'Saving your progress. Please wait.'
      void markComplete()
      return `Marking ${data.title} as completed.`
    },
    help: () => say('lesson_help', (user?.voice_response_language ?? 'en') as VoiceLang),
  })

  useEffect(() => {
    setStatus(data?.lesson_status ?? null)
    if (!data) return
    sectionRef.current = Math.max(-1, Math.min(data.lesson_section ?? -1, data.lesson.body.sections.length - 1))
  }, [data])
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
      const msg = `${data.title} marked as completed. Your progress is saved.`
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
