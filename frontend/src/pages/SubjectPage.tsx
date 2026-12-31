import { Link, useNavigate, useParams } from 'react-router-dom'
import { PageHeading } from '../lib/a11y'
import { useApi } from '../lib/useApi'
import { AVAILABILITY_LABEL, CLASS_LABEL } from '../lib/api'
import type { SubjectChapters } from '../lib/types'
import { Breadcrumbs, ErrorMessage, Loading } from '../components/Status'
import { ArrowUpRight } from '../components/Icons'
import { usePageCommands, useVoiceContext } from '../lib/voice/VoiceProvider'

export default function SubjectPage() {
  const { classLevel, subject } = useParams()
  const navigate = useNavigate()
  const { data, error, loading } = useApi<SubjectChapters>(`/api/curriculum/${classLevel}/${subject}`)
  const label = data ? `${CLASS_LABEL[data.class_level]} ${data.subject.name}` : 'Subject'

  const openChapter = (preferIncomplete: boolean) => {
    const avail = data?.chapters.filter((c) => c.availability === 'available') ?? []
    if (!avail.length) return 'No chapters are available yet in this subject.'
    const target = (preferIncomplete ? avail.find((c) => c.completed_topic_count < c.available_topic_count) : undefined) ?? avail[0]
    navigate(`/chapters/${target.id}`)
    return `Opening Chapter ${target.number}: ${target.title}.`
  }

  usePageCommands({
    start_lesson: () => openChapter(false),
    resume_lesson: () => openChapter(true),
  })
  useVoiceContext({
    page: 'subject',
    subject: data?.subject.slug,
  })

  if (loading) return <Loading what="chapters" />
  if (error || !data) return <ErrorMessage error={error!} />

  const available = data.chapters.filter((c) => c.availability === 'available')
  const others = data.chapters.filter((c) => c.availability !== 'available')

  return (
    <>
      <Breadcrumbs items={[{ label: 'Dashboard', to: '/' }, { label }]} />
      <PageHeading title={label} eyebrow={`${available.length} of ${data.chapters.length} chapters ready`}>{label}</PageHeading>
      <p className="mb-10 text-lg text-muted max-w-2xl">
        {available.length} of {data.chapters.length} chapters have approved lessons. Other chapters are listed so you can see the full syllabus.
      </p>

      <section aria-labelledby="available-heading" className={`mb-12 subject-shelf subject-${subject}`}>
        <h2 id="available-heading" className="h2">
          Available chapters
        </h2>
        {available.length === 0 ? (
          <p>No chapters are available yet in this subject.</p>
        ) : (
          <ul className="grid gap-5 md:grid-cols-2">
            {available.map((c, i) => (
              <li key={c.id} className={`ticket subject-card subject-${subject}`} data-reveal style={{ ['--d' as string]: `${i * 70}ms` }}>
                <div className="ticket-body">
                  <Link to={`/chapters/${c.id}`} className="stretched no-underline font-display font-extrabold text-xl leading-tight" style={{ fontVariationSettings: "'wdth' 112" }}>
                    Chapter {c.number}: {c.title}
                  </Link>
                  <p className="text-muted mt-1">
                    {c.available_topic_count} topics available. {c.completed_topic_count} completed.
                    {c.unit_label ? ` ${c.unit_label}.` : ''}
                  </p>
                </div>
                <span className="ticket-tab" aria-hidden="true">Open<ArrowUpRight /></span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="other-heading">
        <h2 id="other-heading" className="h2">
          Full syllabus: chapters not yet available
        </h2>
        <p className="text-muted mb-4">These chapters are part of the CBSE syllabus but have no approved SAARTHI lesson yet.</p>
        <ul className="card-soft divide-y divide-[var(--line-soft)]">
          {others.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-5">
              <span>Chapter {c.number}: {c.title}<span className="sr-only"> — </span></span>
              <span className="chip chip-plain">{AVAILABILITY_LABEL[c.availability]}</span>
            </li>
          ))}
        </ul>
      </section>
    </>
  )
}
