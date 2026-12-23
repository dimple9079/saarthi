import { Link } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { PageHeading } from '../lib/a11y'
import { useApi } from '../lib/useApi'
import { CLASS_LABEL } from '../lib/api'
import type { ClassSummary, ProgressSummary } from '../lib/types'
import { ErrorMessage, Loading } from '../components/Status'

export default function DashboardPage() {
  const { user } = useAuth()
  const curriculum = useApi<ClassSummary[]>('/api/curriculum')
  const progress = useApi<ProgressSummary>('/api/progress')

  // Show the student's own class first.
  const classes = [...(curriculum.data ?? [])].sort((a, b) =>
    a.class_level === user?.class_level ? -1 : b.class_level === user?.class_level ? 1 : a.class_level - b.class_level,
  )

  return (
    <>
      <PageHeading title="Dashboard">Welcome, {user?.display_name}</PageHeading>

      <section aria-labelledby="progress-heading" className="mb-8">
        <h2 id="progress-heading" className="text-2xl font-bold mb-2">
          Your progress
        </h2>
        {progress.loading && <Loading what="your progress" />}
        {progress.error && <ErrorMessage error={progress.error} />}
        {progress.data && (
          <>
            <p>
              You have completed {progress.data.topics_completed} of {progress.data.available_topics} available topics, and opened{' '}
              {progress.data.topics_started}.
            </p>
            {progress.data.assessments.length > 0 && (
              <>
                <h3 className="text-xl font-semibold mt-4 mb-2">Assessment results</h3>
                <ul className="space-y-2">
                  {progress.data.assessments.map((a) => (
                    <li key={a.topic_id}>
                      <Link to={`/topics/${a.topic_id}/assessment`}>{a.topic_title}</Link>
                      <span>
                        {' '}— best score {a.best_score} out of {a.total}, {a.passed ? 'passed' : 'not passed yet'}, {a.attempts} attempt{a.attempts === 1 ? '' : 's'}.
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {progress.data.recent.length > 0 ? (
              <>
                <h3 className="text-xl font-semibold mt-4 mb-2">Continue learning</h3>
                <ul className="space-y-2">
                  {progress.data.recent.map((r) => (
                    <li key={r.topic_id}>
                      <Link to={`/topics/${r.topic_id}`}>{r.topic_title}</Link>
                      <span>
                        {' '}
                        — {r.chapter_title}, {r.subject_name} {CLASS_LABEL[r.class_level]}.{' '}
                        {r.lesson_status === 'completed' ? 'Completed.' : 'In progress.'}
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p>You have not opened any lessons yet. Choose a class and subject below to begin.</p>
            )}
          </>
        )}
      </section>

      <section aria-labelledby="subjects-heading">
        <h2 id="subjects-heading" className="text-2xl font-bold mb-2">
          Choose your class and subject
        </h2>
        {curriculum.loading && <Loading what="subjects" />}
        {curriculum.error && <ErrorMessage error={curriculum.error} />}
        {classes.map((c) => (
          <section key={c.class_level} aria-labelledby={`class-${c.class_level}`} className="mb-6">
            <h3 id={`class-${c.class_level}`} className="text-xl font-semibold mb-2">
              {CLASS_LABEL[c.class_level]}
            </h3>
            <ul className="grid gap-3 sm:grid-cols-2">
              {c.subjects.map((s) => (
                <li key={s.slug} className="border-2 border-gray-300 rounded bg-white">
                  <Link to={`/class/${c.class_level}/${s.slug}`} className="block p-4">
                    <span className="block text-lg font-semibold">
                      {CLASS_LABEL[c.class_level]} {s.name}
                    </span>
                    <span className="block text-muted no-underline">
                      {s.available_chapters} of {s.total_chapters} chapters available
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </section>
    </>
  )
}
