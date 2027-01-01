import { useState } from 'react'
import { Link } from 'react-router-dom'
import { PageHeading } from '../lib/a11y'
import { useApi } from '../lib/useApi'
import { Breadcrumbs, Loading } from '../components/Status'

interface ChapterQuality {
  learning_objectives_present: boolean
  summary_present: boolean
  definitions_present: boolean
  examples_present: boolean
  sources_present: boolean
  approved_topics: number
  review_topics: number
  draft_topics: number
  approved_practice_questions: number
  approved_assessment_questions: number
  review_questions: number
  classified_difficulty_questions: number
  independent_teacher_approvals: number
  comparable_improvement_ready: boolean
}

interface ChapterReadinessItem {
  chapter_id: number
  subject_slug: string
  subject_name: string
  class_level: number
  number: number
  slug: string
  title: string
  status: string
  topic_count: number
  quality: ChapterQuality
  blockers: string[]
}

interface SubjectClassCell {
  subject_slug: string
  class_level: number
  total_chapters: number
  status_counts: Record<string, number>
  showcase_candidates: ChapterReadinessItem[]
}

interface CurriculumReadinessReport {
  total_chapters: number
  total_topics: number
  duplicate_chapter_keys: string[]
  status_counts: Record<string, number>
  cells: SubjectClassCell[]
  chapters: ChapterReadinessItem[]
}

const STATUS_LABEL: Record<string, string> = {
  not_started: 'Not started',
  draft: 'Draft',
  review_required: 'Review required',
  content_partially_complete: 'Partially complete',
  approved: 'Approved',
  showcase_ready: 'Showcase ready',
}

export default function ReadinessPage() {
  const { data, error, loading } = useApi<CurriculumReadinessReport>('/api/curriculum/readiness')
  const [classFilter, setClassFilter] = useState<'all' | '11' | '12'>('all')
  const [subjectFilter, setSubjectFilter] = useState<string>('all')
  const [statusFilter, setStatusFilter] = useState<string>('all')

  const filtered = (data?.chapters ?? []).filter((ch) => {
    if (classFilter !== 'all' && String(ch.class_level) !== classFilter) return false
    if (subjectFilter !== 'all' && ch.subject_slug !== subjectFilter) return false
    if (statusFilter !== 'all' && ch.status !== statusFilter) return false
    return true
  })

  return (
    <>
      <Breadcrumbs items={[{ label: 'Dashboard', to: '/' }, { label: 'Curriculum Readiness' }]} />
      <PageHeading title="Curriculum Readiness" eyebrow="Evidence-based CBSE Class XI–XII tracker">
        Curriculum Readiness
      </PageHeading>
      <p className="mb-6 text-muted max-w-3xl">
        Every chapter status is derived directly from persisted database records. Review-only chapters are never shown as approved.
      </p>

      {loading && <Loading what="curriculum readiness" />}
      {error && <p role="alert" className="notice notice-bad">{error.message}</p>}

      {data && (
        <div className="space-y-8">
          <section aria-labelledby="readiness-summary-heading" className="grid gap-3 sm:grid-cols-4">
            <h2 id="readiness-summary-heading" className="sr-only">Curriculum summary counts</h2>
            <div className="atlas-panel p-4">
              <p className="eyebrow">Total chapters</p>
              <p className="text-2xl font-bold mt-1">{data.total_chapters}</p>
            </div>
            <div className="atlas-panel p-4">
              <p className="eyebrow">Approved</p>
              <p className="text-2xl font-bold mt-1">{data.status_counts.approved ?? 0}</p>
            </div>
            <div className="atlas-panel p-4">
              <p className="eyebrow">Review required</p>
              <p className="text-2xl font-bold mt-1">{data.status_counts.review_required ?? 0}</p>
            </div>
            <div className="atlas-panel p-4">
              <p className="eyebrow">Not started</p>
              <p className="text-2xl font-bold mt-1">{data.status_counts.not_started ?? 0}</p>
            </div>
          </section>

          <section aria-labelledby="showcase-matrix-heading" className="space-y-3">
            <h2 id="showcase-matrix-heading" className="h2">Eight-chapter showcase tracker</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {data.cells.map((cell) => {
                const top = cell.showcase_candidates[0]
                return (
                  <article key={`${cell.subject_slug}-${cell.class_level}`} className="card-soft p-4 space-y-1 text-sm">
                    <p className="eyebrow capitalize">{cell.subject_slug} · Class {cell.class_level}</p>
                    {top ? (
                      <>
                        <p className="font-semibold">
                          {top.status === 'approved' || top.status === 'showcase_ready' ? (
                            <Link to={`/chapters/${top.chapter_id}`}>{top.title}</Link>
                          ) : (
                            top.title
                          )}
                        </p>
                        <p className="text-xs">
                          Status: <strong>{STATUS_LABEL[top.status] ?? top.status}</strong>
                        </p>
                        <p className="text-xs text-muted">
                          {top.quality.approved_topics}/{top.topic_count} topics approved · {top.quality.classified_difficulty_questions} difficulty-reviewed Q
                        </p>
                        {top.blockers.length > 0 && (
                          <p className="text-xs text-muted">Blocker: {top.blockers[0]}</p>
                        )}
                      </>
                    ) : (
                      <p className="text-muted">No showcase candidate authored yet.</p>
                    )}
                  </article>
                )
              })}
            </div>
          </section>

          <section aria-labelledby="all-chapters-heading" className="space-y-4">
            <div className="flex flex-wrap items-end gap-3">
              <h2 id="all-chapters-heading" className="h2 !mb-0 mr-auto">All chapters ({filtered.length})</h2>
              <label className="text-xs">
                <span className="block mb-1 font-medium">Class</span>
                <select className="field !min-h-[2.2rem]" value={classFilter} onChange={(e) => setClassFilter(e.target.value as 'all' | '11' | '12')}>
                  <option value="all">All</option>
                  <option value="11">Class XI</option>
                  <option value="12">Class XII</option>
                </select>
              </label>
              <label className="text-xs">
                <span className="block mb-1 font-medium">Subject</span>
                <select className="field !min-h-[2.2rem]" value={subjectFilter} onChange={(e) => setSubjectFilter(e.target.value)}>
                  <option value="all">All</option>
                  <option value="physics">Physics</option>
                  <option value="chemistry">Chemistry</option>
                  <option value="mathematics">Mathematics</option>
                  <option value="biology">Biology</option>
                </select>
              </label>
              <label className="text-xs">
                <span className="block mb-1 font-medium">Status</span>
                <select className="field !min-h-[2.2rem]" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                  <option value="all">All</option>
                  {Object.entries(STATUS_LABEL).map(([k, v]) => (
                    <option key={k} value={k}>{v}</option>
                  ))}
                </select>
              </label>
            </div>

            <div className="overflow-x-auto atlas-panel">
              <table className="w-full text-sm text-left">
                <caption className="sr-only">CBSE Class XI and XII chapter readiness table</caption>
                <thead>
                  <tr className="border-b border-[var(--line)]">
                    <th scope="col" className="p-3">Subject</th>
                    <th scope="col" className="p-3">Class</th>
                    <th scope="col" className="p-3">Chapter</th>
                    <th scope="col" className="p-3">Status</th>
                    <th scope="col" className="p-3">Topics</th>
                    <th scope="col" className="p-3">Approved Q (P/A)</th>
                    <th scope="col" className="p-3">Difficulty reviewed</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((ch) => (
                    <tr key={ch.chapter_id} className="border-b border-[var(--line)] last:border-b-0">
                      <td className="p-3 capitalize">{ch.subject_name}</td>
                      <td className="p-3">{ch.class_level}</td>
                      <td className="p-3">
                        {ch.status === 'approved' || ch.status === 'showcase_ready' ? (
                          <Link to={`/chapters/${ch.chapter_id}`} className="font-semibold">{ch.title}</Link>
                        ) : (
                          ch.title
                        )}
                      </td>
                      <td className="p-3">{STATUS_LABEL[ch.status] ?? ch.status}</td>
                      <td className="p-3">{ch.quality.approved_topics}/{ch.topic_count}</td>
                      <td className="p-3">{ch.quality.approved_practice_questions}/{ch.quality.approved_assessment_questions}</td>
                      <td className="p-3">{ch.quality.classified_difficulty_questions}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </>
  )
}
