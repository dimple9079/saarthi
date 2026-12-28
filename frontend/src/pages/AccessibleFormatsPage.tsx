import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { PageHeading } from '../lib/a11y'
import { CLASS_LABEL, apiUrl } from '../lib/api'
import { useApi } from '../lib/useApi'
import type { TopicDetail } from '../lib/types'
import { Breadcrumbs, ErrorMessage, Loading } from '../components/Status'
import { DownloadLink } from '../components/DownloadLink'

interface BrailleInfo {
  title: string
  standards: { prose: string; mathematics: string }
  liblouis_version: string
  pages: number
  unsupported_symbols: Record<string, number>
  notes: string[]
  verification: string
  pairs: { kind: string; print: string; braille: string }[]
}

interface TactileInfo {
  verification: string
  production: { page: string; media: string; braille: string; orientation: string; pdf_available: boolean }
  graphics: {
    id: string
    title: string
    objective: string
    components: { name: string; label: string; description: string }[]
    spatial_relationships: string[]
    touch_instructions: string[]
    description: string
  }[]
}

export default function AccessibleFormatsPage() {
  const { topicId } = useParams()
  const [code, setCode] = useState<'ueb' | 'nemeth'>('ueb')
  const [contracted, setContracted] = useState(true)
  const topic = useApi<TopicDetail>(`/api/topics/${topicId}?lang=en`)
  const query = `code=${code}&contracted=${contracted}&lang=en`
  const braille = useApi<BrailleInfo>(`/api/topics/${topicId}/braille?${query}`)
  const tactile = useApi<TactileInfo>(`/api/topics/${topicId}/tactile`)

  if (topic.loading && !topic.data) return <Loading what="topic" />
  if (topic.error || !topic.data) return <ErrorMessage error={topic.error!} />
  const t = topic.data
  const base = apiUrl(`/api/topics/${t.id}/braille?${query}`)

  return (
    <>
      <Breadcrumbs
        items={[
          { label: 'Dashboard', to: '/' },
          { label: `${CLASS_LABEL[t.class_level]} ${t.subject_name}`, to: `/class/${t.class_level}/${t.subject_slug}` },
          { label: t.chapter_title, to: `/chapters/${t.chapter_id}` },
          { label: t.title, to: `/topics/${t.id}` },
          { label: 'Braille and tactile formats' },
        ]}
      />
      <PageHeading title={`Braille and tactile formats: ${t.title}`} eyebrow="Braille · tactile · offline files">Braille and tactile formats: {t.title}</PageHeading>

      <p className="mb-3">
        If you use a screen reader with a refreshable braille display, you can read the{' '}
        <Link to={`/topics/${t.id}`}>lesson page</Link> directly; your screen reader produces the braille. The files on this page are for
        embossing on paper, reading offline on a braille notetaker, or giving to a teacher to produce tactile diagrams.
      </p>
      <p className="mb-6 notice notice-warn">
        These formats are generated automatically from the approved English lesson. They have not yet been checked by a certified braille
        transcriber or tested on braille hardware or by touch. Please report any errors to your teacher.
      </p>

      <section aria-labelledby="braille-heading" className="mb-10">
        <h2 id="braille-heading" className="h2 !mb-4">Braille lesson file</h2>
        <form onSubmit={(e) => e.preventDefault()} className="mb-6 grid gap-4 md:grid-cols-2">
          <fieldset>
            <legend className="font-bold mb-2">Braille code for mathematics and science</legend>
            <label className="option mb-2">
              <input type="radio" name="math-code" checked={code === 'ueb'} onChange={() => setCode('ueb')} />
              Unified English Braille technical (recommended)
            </label>
            <label className="option mb-2">
              <input type="radio" name="math-code" checked={code === 'nemeth'} onChange={() => setCode('nemeth')} />
              Nemeth Code (experimental, partial)
            </label>
          </fieldset>
          <fieldset>
            <legend className="font-bold mb-2">English braille grade</legend>
            <label className="option mb-2">
              <input type="radio" name="grade" checked={contracted} onChange={() => setContracted(true)} />
              Contracted (grade 2)
            </label>
            <label className="option mb-2">
              <input type="radio" name="grade" checked={!contracted} onChange={() => setContracted(false)} />
              Uncontracted (grade 1)
            </label>
          </fieldset>
        </form>

        {braille.loading && !braille.data && <p role="status" className="flex items-center gap-2"><span aria-hidden="true" className="spinner" />Preparing braille…</p>}
        {braille.error && <p role="alert" className="notice notice-bad">{braille.error.message}</p>}
        {braille.data && (
          <div aria-live="polite" aria-busy={braille.loading} className="atlas-panel p-5 sm:p-6">
            <ul className="list-disc pl-6 mb-3">
              <li>English text: {braille.data.standards.prose}.</li>
              <li>Mathematics: {braille.data.standards.mathematics}.</li>
              <li>{braille.data.pages} braille pages of 40 cells by 25 lines.</li>
              <li>
                {Object.keys(braille.data.unsupported_symbols).length === 0
                  ? 'No unsupported symbols were found.'
                  : `Unsupported symbols, written as "unsupported symbol" in the file: ${Object.keys(braille.data.unsupported_symbols).join(', ')}.`}
              </li>
            </ul>
            <ul className="flex flex-wrap gap-3 mb-4">
              <li><DownloadLink href={`${base}&format=brf`} filename={`topic-${t.id}.brf`}>Download braille ready file (BRF) for embossers and notetakers</DownloadLink></li>
              <li><DownloadLink href={`${base}&format=txt`} filename={`topic-${t.id}-unicode-braille.txt`}>Download Unicode braille text file</DownloadLink></li>
            </ul>
            {braille.data.notes.length > 0 && (
              <>
                <h3 className="h3">Transcription notes</h3>
                <ul className="list-disc pl-6 mb-3">{braille.data.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>
              </>
            )}
            <details className="mb-2">
              <summary className="cursor-pointer font-semibold">Show print and braille side by side (for teachers checking the file)</summary>
              <p className="text-muted my-2">Screen readers usually read braille characters as dot numbers, so this preview is mainly for sighted checking.</p>
              <div className="table-wrap" tabIndex={0} role="region" aria-label="Print and braille side by side"><table className="border-collapse w-full">
                <caption className="sr-only">Print text and its braille translation, line by line</caption>
                <thead><tr><th scope="col" className="text-left p-1">Print</th><th scope="col" className="text-left p-1">Braille</th></tr></thead>
                <tbody>
                  {braille.data.pairs.slice(0, 60).map((p, i) => (
                    <tr key={i} className="border-t border-[var(--line-soft)] align-top">
                      <td className="p-1">{p.print}</td>
                      <td className="p-1 font-mono break-all">{p.braille}</td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
              {braille.data.pairs.length > 60 && <p className="mt-2">Showing the first 60 of {braille.data.pairs.length} lines. The download contains everything.</p>}
            </details>
          </div>
        )}
      </section>

      <section aria-labelledby="tactile-heading" className="mb-10">
        <h2 id="tactile-heading" className="h2 !mb-4">Tactile diagrams</h2>
        {tactile.loading && !tactile.data && <p role="status">Loading tactile diagrams…</p>}
        {tactile.error && <p role="alert">{tactile.error.message}</p>}
        {tactile.data && (
          <>
            <p className="mb-2">{tactile.data.verification}</p>
            <h3 className="h3">How to produce them</h3>
            <ul className="list-disc pl-6 mb-6">
              <li>{tactile.data.production.page}.</li>
              <li>{tactile.data.production.media}.</li>
              <li>{tactile.data.production.braille}.</li>
              <li>{tactile.data.production.orientation}.</li>
            </ul>
            {tactile.data.graphics.map((g) => (
              <article key={g.id} aria-labelledby={`tg-${g.id}`} className="mb-8 card p-5 sm:p-6">
                <h3 id={`tg-${g.id}`} className="h3">{g.title}</h3>
                <p className="mb-2"><strong>Objective:</strong> {g.objective}</p>
                <p className="mb-2"><strong>Description:</strong> {g.description}</p>
                <h4 className="font-bold mt-4 mb-1">Parts of the diagram</h4>
                <ul className="list-disc pl-6 mb-2">
                  {g.components.map((c, i) => (
                    <li key={i}>{c.name}{c.label ? ` (braille label: ${c.label})` : ''}: {c.description}</li>
                  ))}
                </ul>
                <h4 className="font-bold mt-4 mb-1">Where things are</h4>
                <ul className="list-disc pl-6 mb-2">{g.spatial_relationships.map((s, i) => <li key={i}>{s}</li>)}</ul>
                <h4 className="font-bold mt-4 mb-1">How to explore it by touch</h4>
                <ol className="list-decimal pl-6 mb-2">{g.touch_instructions.map((s, i) => <li key={i}>{s}</li>)}</ol>
                <ul className="flex flex-wrap gap-3 mt-4">
                  <li><DownloadLink href={apiUrl(`/api/topics/${t.id}/tactile/${g.id}?format=svg`)} filename={`${g.id}.svg`}>Download {g.title} as SVG</DownloadLink></li>
                  {tactile.data!.production.pdf_available && (
                    <li><DownloadLink href={apiUrl(`/api/topics/${t.id}/tactile/${g.id}?format=pdf`)} filename={`${g.id}.pdf`}>Download {g.title} as PDF</DownloadLink></li>
                  )}
                </ul>
              </article>
            ))}
          </>
        )}
      </section>

      <p><Link className="btn btn-outline" to={`/topics/${t.id}`}>Back to the lesson: {t.title}</Link></p>
    </>
  )
}
