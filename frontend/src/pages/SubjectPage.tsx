import { Link, useParams } from 'react-router-dom'
import { PageHeading } from '../lib/a11y'
import { useApi } from '../lib/useApi'
import { AVAILABILITY_LABEL, CLASS_LABEL } from '../lib/api'
import type { SubjectChapters } from '../lib/types'
import { Breadcrumbs, ErrorMessage, Loading } from '../components/Status'

export default function SubjectPage() {
  const { classLevel, subject } = useParams()
  const { data, error, loading } = useApi<SubjectChapters>(`/api/curriculum/${classLevel}/${subject}`)
  const label = data ? `${CLASS_LABEL[data.class_level]} ${data.subject.name}` : 'Subject'

  if (loading) return <Loading what="chapters" />
  if (error || !data) return <ErrorMessage error={error!} />

  const available = data.chapters.filter((c) => c.availability === 'available')
  const others = data.chapters.filter((c) => c.availability !== 'available')

  return (
    <>
      <Breadcrumbs items={[{ label: 'Dashboard', to: '/' }, { label }]} />
      <PageHeading title={label}>{label}</PageHeading>
      <p className="mb-6">
        {available.length} of {data.chapters.length} chapters have approved lessons. Other chapters are listed so you can see the full syllabus.
      </p>

      <section aria-labelledby="available-heading" className="mb-8">
        <h2 id="available-heading" className="text-2xl font-bold mb-2">
          Available chapters
        </h2>
        {available.length === 0 ? (
          <p>No chapters are available yet in this subject.</p>
        ) : (
          <ul className="space-y-3">
            {available.map((c) => (
              <li key={c.id} className="border-2 border-gray-300 rounded bg-white p-4">
                <Link to={`/chapters/${c.id}`} className="text-lg font-semibold">
                  Chapter {c.number}: {c.title}
                </Link>
                <p className="text-muted">
                  {c.available_topic_count} topics available. {c.completed_topic_count} completed.
                  {c.unit_label ? ` ${c.unit_label}.` : ''}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="other-heading">
        <h2 id="other-heading" className="text-2xl font-bold mb-2">
          Full syllabus: chapters not yet available
        </h2>
        <ul className="space-y-1">
          {others.map((c) => (
            <li key={c.id}>
              Chapter {c.number}: {c.title} — {AVAILABILITY_LABEL[c.availability]}
            </li>
          ))}
        </ul>
      </section>
    </>
  )
}
