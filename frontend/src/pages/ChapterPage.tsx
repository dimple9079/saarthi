import { Link, useParams } from 'react-router-dom'
import { PageHeading } from '../lib/a11y'
import { useApi } from '../lib/useApi'
import { AVAILABILITY_LABEL, CLASS_LABEL } from '../lib/api'
import type { ChapterDetail } from '../lib/types'
import { Breadcrumbs, ErrorMessage, Loading } from '../components/Status'

export default function ChapterPage() {
  const { chapterId } = useParams()
  const { data, error, loading } = useApi<ChapterDetail>(`/api/chapters/${chapterId}`)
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
      <PageHeading title={data.title}>
        Chapter {data.number}: {data.title}
      </PageHeading>
      {data.summary && <p className="mb-2">{data.summary}</p>}
      <p className="text-muted mb-6">
        {[data.unit_label, data.textbook_reference, `Syllabus session ${data.syllabus_session}`].filter(Boolean).join('. ')}.
      </p>
      <h2 id="topics-heading" className="text-2xl font-bold mb-2">Topics</h2>
      <p className="mb-3">
        {data.completed_topic_count} of {data.available_topic_count} topics completed.
      </p>
      <ol aria-labelledby="topics-heading" className="space-y-3">
        {data.topics.map((t) => (
          <li key={t.id} className="border-2 border-gray-300 rounded bg-white p-4">
            {t.availability === 'available' ? (
              <Link to={`/topics/${t.id}`} className="text-lg font-semibold">
                {t.title}
              </Link>
            ) : (
              <span className="text-lg font-semibold">{t.title}</span>
            )}
            <span className="block text-muted">
              {t.availability !== 'available'
                ? AVAILABILITY_LABEL[t.availability]
                : t.lesson_status === 'completed'
                  ? 'Completed'
                  : t.lesson_status === 'started'
                    ? 'In progress'
                    : 'Not started'}
            </span>
          </li>
        ))}
      </ol>
    </>
  )
}
