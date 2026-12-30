import { Link, useNavigate, useParams } from 'react-router-dom'
import { PageHeading } from '../lib/a11y'
import { useApi } from '../lib/useApi'
import { AVAILABILITY_LABEL, CLASS_LABEL } from '../lib/api'
import type { ChapterDetail } from '../lib/types'
import { Breadcrumbs, ErrorMessage, Loading } from '../components/Status'
import { ArrowUpRight } from '../components/Icons'
import { usePageCommands, useVoiceContext } from '../lib/voice/VoiceProvider'

export default function ChapterPage() {
  const { chapterId } = useParams()
  const navigate = useNavigate()
  const { data, error, loading } = useApi<ChapterDetail>(`/api/chapters/${chapterId}`)

  const openFirstLesson = (preferIncomplete: boolean) => {
    const available = data?.topics.filter((t) => t.availability === 'available') ?? []
    if (!available.length) return 'No lessons are available yet in this chapter.'
    const target = (preferIncomplete ? available.find((t) => t.lesson_status !== 'completed') : undefined) ?? available[0]
    navigate(`/topics/${target.id}`)
    return `Opening ${target.title}.`
  }

  usePageCommands({
    start_lesson: () => openFirstLesson(false),
    resume_lesson: () => openFirstLesson(true),
  })
  useVoiceContext({
    page: 'chapter',
    class_level: data?.class_level,
    subject: data?.subject_slug,
    chapter_title: data?.title,
  })
  if (loading) return <Loading what="chapter" />
  if (error || !data) return <ErrorMessage error={error!} />
  const subjectLabel = `${CLASS_LABEL[data.class_level]} ${data.subject_name}`

  return (
    <>
      <Breadcrumbs
        items={[
          { label: 'Dashboard', to: '/' },
          { label: subjectLabel, to: `/class/${data.class_level}/${data.subject_slug}` },
          { label: data.title },
        ]}
      />
      <PageHeading title={data.title} eyebrow={subjectLabel}>
        Chapter {data.number}: {data.title}
      </PageHeading>
      {data.summary && <p className="mb-2 text-lg max-w-3xl">{data.summary}</p>}
      <p className="text-muted mb-10 text-sm">
        {[data.unit_label, data.textbook_reference, `Syllabus session ${data.syllabus_session}`].filter(Boolean).join('. ')}.
      </p>
      <h2 id="topics-heading" className="h2">Topics</h2>
      <p className="mb-5 text-muted">
        {data.completed_topic_count} of {data.available_topic_count} topics completed.
      </p>
      <ol aria-labelledby="topics-heading" className={`atlas-section subject-${data.subject_slug} grid gap-4`}>
        {data.topics.map((t, i) => {
          const status = t.availability !== 'available'
            ? AVAILABILITY_LABEL[t.availability]
            : t.lesson_status === 'completed'
              ? 'Completed'
              : t.lesson_status === 'started'
                ? 'In progress'
                : 'Not started'
          const open = t.availability === 'available'
          return (
            <li key={t.id} className={`ticket ${open ? '' : '!shadow-none'}`} data-reveal style={{ ['--d' as string]: `${i * 60}ms` }}>
              <div className="ticket-body flex items-start gap-4">
                <span aria-hidden="true" className="display text-3xl text-[var(--accent-text)] w-10 shrink-0">{String(i + 1).padStart(2, '0')}</span>
                <div className="min-w-0">
                  {open ? (
                    <Link to={`/topics/${t.id}`} className="stretched no-underline text-lg font-bold">
                      {t.title}
                    </Link>
                  ) : (
                    <span className="text-lg font-bold">{t.title}</span>
                  )}
                  <span className="block mt-1">
                    <span className={`chip ${status === 'Completed' ? 'chip-ok' : status === 'In progress' ? 'chip-warn' : 'chip-plain'}`}>{status}</span>
                  </span>
                </div>
              </div>
              <span className={`ticket-tab ${open ? '' : 'is-muted'}`} aria-hidden="true">{open ? <>Start<ArrowUpRight /></> : 'Later'}</span>
            </li>
          )
        })}
      </ol>
    </>
  )
}
