import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { PageHeading } from '../lib/a11y'
import { useApi } from '../lib/useApi'
import { CLASS_LABEL } from '../lib/api'
import type { ClassSummary, ProgressSummary } from '../lib/types'
import { ErrorMessage, Loading } from '../components/Status'
import { ArrowUpRight, Sparkle } from '../components/Icons'
import { usePageCommands } from '../lib/voice/VoiceProvider'
import type { VoiceLang } from '../lib/voice/messages'
import { reply } from '../lib/voice/replies'

export default function DashboardPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const voiceLanguage = (user?.voice_response_language ?? 'en') as VoiceLang
  const curriculum = useApi<ClassSummary[]>('/api/curriculum')
  const progress = useApi<ProgressSummary>('/api/progress')

  usePageCommands({
    resume_lesson: () => {
      if (progress.loading && !progress.data) {
        return voiceLanguage === 'hi' ? 'आपकी सहेजी प्रगति अभी लोड हो रही है। कृपया एक क्षण बाद फिर कहिए।'
          : voiceLanguage === 'hinglish' ? 'Aapki saved progress abhi load ho rahi hai. Thodi der baad phir boliye.'
            : voiceLanguage === 'mr' ? 'तुमची जतन केलेली प्रगती अजून लोड होत आहे. थोड्या वेळाने पुन्हा सांगा.'
              : 'Your saved progress is still loading. Please try again in a moment.'
      }
      const recent = progress.data?.recent ?? []
      if (!recent.length) return reply('no_lessons_started', voiceLanguage)
      const target = recent.find((r) => r.lesson_status !== 'completed') ?? recent[0]
      navigate(`/topics/${target.topic_id}`)
      return reply('continue_opening', voiceLanguage, target.topic_title)
    },
  })

  // Show the student's own class first.
  const classes = [...(curriculum.data ?? [])].sort((a, b) =>
    a.class_level === user?.class_level ? -1 : b.class_level === user?.class_level ? 1 : a.class_level - b.class_level,
  )
  const p = progress.data
  const pct = p && p.available_topics ? Math.round((p.topics_completed / p.available_topics) * 100) : 0

  return (
    <>
      <div className="atlas-hero p-6 sm:p-8 grid gap-8 lg:grid-cols-[1.4fr_1fr] lg:items-end mb-12">
        <div className="relative">
          <Sparkle className="twinkle absolute -top-2 right-4 hidden sm:block" />
          <PageHeading title="Dashboard" size="xl" eyebrow={<>{user?.class_level ? CLASS_LABEL[user.class_level] : 'Student'} · CBSE Science · Pilot</>}>
            Welcome, <span className="accent-serif">{user?.display_name}</span>
          </PageHeading>
          <p className="text-lg text-muted max-w-xl">
            Lessons, practice and assessments built for screen readers and voice. Pick up where you stopped, or choose a subject below.
          </p>
        </div>

        <section aria-labelledby="progress-heading" className="atlas-panel p-5 sm:p-6" data-reveal>
          <h2 id="progress-heading" className="eyebrow mb-3">Your progress</h2>
          {progress.loading && <Loading what="your progress" />}
          {progress.error && <ErrorMessage error={progress.error} />}
          {p && (
            <>
              <p aria-hidden="true" className="display text-5xl sm:text-6xl">
                {p.topics_completed}<span className="text-muted text-3xl sm:text-4xl"> / {p.available_topics}</span>
              </p>
              <div aria-hidden="true" className="atlas-progress mt-3">
                <span style={{ width: `${pct}%` }} />
              </div>
              <p className="mt-3">
                You have completed {p.topics_completed} of {p.available_topics} available topics, and opened{' '}
                {p.topics_started}.
              </p>
            </>
          )}
        </section>
      </div>

      {p && (
        <div className="grid gap-8 lg:grid-cols-2 mb-14">
          <section aria-labelledby="continue-heading" data-reveal>
            <h2 id="continue-heading" className="h2">Continue learning</h2>
            {p.recent.length > 0 ? (
              <ul className="space-y-4">
                {p.recent.map((r) => (
                  <li key={r.topic_id}>
                    <Link to={`/topics/${r.topic_id}`} className="ticket">
                      <span className="ticket-body">
                        <span aria-hidden="true" className="block text-xs font-bold uppercase tracking-[.12em] text-muted">{r.subject_name} · {CLASS_LABEL[r.class_level]}</span>
                        <span className="block text-lg font-bold leading-snug mt-1">{r.topic_title}</span>
                        <span className="block text-sm text-muted mt-1">
                          <span className="sr-only">, </span>{r.chapter_title}, {r.subject_name} {CLASS_LABEL[r.class_level]}.{' '}
                          {r.lesson_status === 'completed' ? 'Completed.' : 'In progress.'}
                        </span>
                      </span>
                      <span className={`ticket-tab ${r.lesson_status === 'completed' ? 'is-muted' : ''}`} aria-hidden="true">
                        {r.lesson_status === 'completed' ? 'Review' : 'Resume'}<ArrowUpRight />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="card-soft p-5">You have not opened any lessons yet. Choose a class and subject below to begin.</p>
            )}
          </section>

          <section aria-labelledby="assess-heading" data-reveal style={{ ['--d' as string]: '80ms' }}>
            <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
              <h2 id="assess-heading" className="h2 !mb-0">Assessment results</h2>
              <Link to="/exams" className="btn btn-outline btn-sm">
                Mock exams &amp; readiness<ArrowUpRight />
              </Link>
            </div>
            {p.assessments.length > 0 ? (
              <ul className="card divide-y divide-[var(--line-soft)]">
                {p.assessments.map((a) => (
                  <li key={a.topic_id} className="p-4 sm:p-5 flex flex-wrap items-center gap-x-4 gap-y-2">
                    <span className={`chip ${a.passed ? 'chip-ok' : 'chip-warn'}`} aria-hidden="true">{a.passed ? 'Passed' : 'Not passed yet'}</span>
                    <span className="flex-1 min-w-[12rem]">
                      <Link to={`/topics/${a.topic_id}/assessment`} className="font-semibold">{a.topic_title}</Link>
                      <span className="text-muted">
                        {' '}— best score {a.best_score} out of {a.total}, {a.passed ? 'passed' : 'not passed yet'}, {a.attempts} attempt{a.attempts === 1 ? '' : 's'}.
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="card-soft p-5">No assessments taken yet. Each topic ends with a short assessment you can retake.</p>
            )}
          </section>
        </div>
      )}

      <section aria-labelledby="subjects-heading">
        <h2 id="subjects-heading" className="display text-[clamp(1.8rem,4vw,2.8rem)] mb-6" data-reveal>
          Choose your class <span className="accent-serif">and subject</span>
        </h2>
        {curriculum.loading && <Loading what="subjects" />}
        {curriculum.error && <ErrorMessage error={curriculum.error} />}
        {classes.map((c) => (
          <section key={c.class_level} aria-labelledby={`class-${c.class_level}`} className="mb-10">
            <h3 id={`class-${c.class_level}`} className="eyebrow mb-4">{CLASS_LABEL[c.class_level]}</h3>
            <ul className="grid gap-5 sm:grid-cols-2">
              {c.subjects.map((s, i) => (
                <li key={s.slug} data-reveal style={{ ['--d' as string]: `${i * 70}ms` }}>
                  <Link to={`/class/${c.class_level}/${s.slug}`} className={`ticket subject-card subject-${s.slug} h-full`}>
                    <span className="ticket-body">
                      <span className="block font-display font-extrabold text-xl" style={{ fontVariationSettings: "'wdth' 112" }}>
                        {CLASS_LABEL[c.class_level]} {s.name}
                      </span>
                      <span className="block text-muted mt-1">
                        {s.available_chapters} of {s.total_chapters} chapters available
                      </span>
                    </span>
                    <span className={`ticket-tab ${s.available_chapters ? '' : 'is-muted'}`} aria-hidden="true">
                      {s.available_chapters ? 'Open' : 'Syllabus'}<ArrowUpRight />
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
