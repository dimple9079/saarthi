import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { PageHeading, useAnnounce } from '../lib/a11y'
import { api, ApiError, CLASS_LABEL } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useApi } from '../lib/useApi'
import type { TopicDetail, User } from '../lib/types'
import { Breadcrumbs, ErrorMessage, Loading } from '../components/Status'
import { LessonBlock } from '../components/LessonBlocks'
import { usePageCommands } from '../lib/voice/VoiceProvider'

const LANG_NAME: Record<string, string> = { en: 'English', hi: 'Hindi' }

export default function TopicPage() {
  const { topicId } = useParams()
  const { user, setUser } = useAuth()
  const announce = useAnnounce()
  const [lang, setLang] = useState<string>(user?.content_language ?? 'en')
  const { data, error, loading } = useApi<TopicDetail>(`/api/topics/${topicId}?lang=${lang}`)
  const [status, setStatus] = useState<TopicDetail['lesson_status']>(null)
  const [saving, setSaving] = useState(false)

  const navigate = useNavigate()
  usePageCommands({
    next_topic: () => { if (!data?.next_topic) return 'This is the last topic in the chapter.'; navigate(`/topics/${data.next_topic.id}`); return `Opening ${data.next_topic.title}.` },
    previous_topic: () => { if (!data?.previous_topic) return 'This is the first topic in the chapter.'; navigate(`/topics/${data.previous_topic.id}`); return `Opening ${data.previous_topic.title}.` },
    repeat: () => (data ? `${data.title}. ${data.lesson.body.summary}` : ''),
  })

  useEffect(() => setStatus(data?.lesson_status ?? null), [data])
  useEffect(() => {
    if (data?.language_fallback) announce(`A reviewed ${LANG_NAME[data.requested_language]} version of this lesson is not available yet. Showing English.`)
  }, [data, announce])

  async function changeLanguage(next: string) {
    setLang(next)
    try {
      setUser(await api.patch<User>('/api/auth/me', { content_language: next }))
    } catch {
      /* preference save is non-critical */
    }
  }

  async function markComplete() {
    if (!data || saving) return
    setSaving(true)
    try {
      await api.post(`/api/progress/topics/${data.id}/complete`)
      setStatus('completed')
      window.setTimeout(() => document.getElementById('progress-status')?.focus(), 0)
      announce(`${data.title} marked as completed. Your progress is saved.`)
    } catch (e) {
      announce(e instanceof ApiError ? e.message : 'Could not save progress.', 'assertive')
    } finally {
      setSaving(false)
    }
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
      <PageHeading title={data.title}>
        Topic {data.order}: {data.title}
      </PageHeading>

      <nav aria-label="Lesson tools" className="mb-6">
        <ul className="flex flex-wrap gap-x-6 gap-y-2">
          {data.practice_count > 0 && <li><Link to={`/topics/${data.id}/practice`}>Practice questions ({data.practice_count})</Link></li>}
          {data.assessment_count > 0 && <li><Link to={`/topics/${data.id}/assessment`}>Take the assessment ({data.assessment_count} questions)</Link></li>}
          <li><Link to={`/topics/${data.id}/ask`}>Ask the AI Teacher about this topic</Link></li>
          <li><Link to={`/topics/${data.id}/formats`}>Braille file and tactile diagrams</Link></li>
        </ul>
      </nav>

      <fieldset className="mb-4">
        <legend className="font-semibold">Lesson language</legend>
        <div className="flex gap-4">
          {['en', 'hi'].map((l) => (
            <label key={l} className="flex items-center gap-2">
              <input type="radio" name="lesson-lang" value={l} checked={lang === l} onChange={() => changeLanguage(l)} />
              {LANG_NAME[l]}
              {!data.available_languages.includes(l) && ' (not yet reviewed)'}
            </label>
          ))}
        </div>
      </fieldset>
      {data.language_fallback && (
        <p className="border-l-4 border-amber-700 bg-amber-50 p-3 mb-4">
          A reviewed {LANG_NAME[data.requested_language]} version of this lesson is not available yet. Showing the approved English lesson.
        </p>
      )}

      <article lang={data.lesson.language} aria-label={`Lesson: ${data.title}`}>
        <section aria-labelledby="overview-heading" className="mb-6">
          <h2 id="overview-heading" className="text-2xl font-bold mb-2">Overview</h2>
          <p className="mb-3">{body.summary}</p>
          <h3 className="text-xl font-semibold mb-1">What you will learn</h3>
          <ul className="list-disc pl-6">{body.learning_objectives.map((o, i) => <li key={i}>{o}</li>)}</ul>
        </section>
        <section aria-labelledby="content-heading">
          <h2 id="content-heading" className="text-2xl font-bold mb-2">Lesson</h2>
          {body.sections.map((b, i) => (
            <LessonBlock key={i} block={b} id={`block-${i}`} />
          ))}
        </section>
      </article>

      <section aria-labelledby="progress-heading" className="my-8 border-2 border-gray-400 rounded p-4 bg-white">
        <h2 id="progress-heading" className="text-2xl font-bold mb-2">Your progress on this topic</h2>
        <p id="progress-status" tabIndex={-1} className="mb-2">Status: {status === 'completed' ? 'Completed' : 'In progress'}.</p>
        {status !== 'completed' && (
          <button type="button" onClick={markComplete} aria-disabled={saving} className="bg-brand text-white font-semibold px-5 py-2 rounded hover:bg-brand-dark aria-disabled:opacity-60">
            {saving ? 'Saving…' : 'Mark this lesson as completed'}
          </button>
        )}
      </section>

      {(data.practice_count > 0 || data.assessment_count > 0) && (
        <section aria-labelledby="next-steps-heading" className="my-6">
          <h2 id="next-steps-heading" className="text-2xl font-bold mb-2">Check your understanding</h2>
          <ul className="list-disc pl-6">
            {data.practice_count > 0 && <li><Link to={`/topics/${data.id}/practice`}>Practise with {data.practice_count} questions and instant feedback</Link></li>}
            {data.assessment_count > 0 && <li><Link to={`/topics/${data.id}/assessment`}>Take the {data.assessment_count}-question assessment</Link></li>}
            <li><Link to={`/topics/${data.id}/ask`}>Ask the AI Teacher a question</Link></li>
          </ul>
        </section>
      )}

      <nav aria-label="Topic navigation" className="my-6">
        <ul className="flex flex-wrap justify-between gap-4">
          <li>{data.previous_topic && <Link to={`/topics/${data.previous_topic.id}`}>Previous topic: {data.previous_topic.title}</Link>}</li>
          <li>
            {data.next_topic ? (
              <Link to={`/topics/${data.next_topic.id}`}>Next topic: {data.next_topic.title}</Link>
            ) : (
              <Link to={`/chapters/${data.chapter_id}`}>Back to chapter: {data.chapter_title}</Link>
            )}
          </li>
        </ul>
      </nav>

      <section aria-labelledby="sources-heading" className="my-8 text-muted">
        <h2 id="sources-heading" className="text-xl font-bold mb-2 text-ink">Sources and review</h2>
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
    </>
  )
}
