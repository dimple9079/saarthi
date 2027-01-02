import { useMemo, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Breadcrumbs } from '../components/Status'
import { AudioGraphSonifyControls } from '../components/AudioGraphSonifyControls'
import { PageHeading, useAnnounce } from '../lib/a11y'
import { apiUrl } from '../lib/api'
import { useAuth } from '../lib/auth'
import { speak } from '../lib/voice/VoiceProvider'
import type { GraphAnalysis } from '../lib/voice/graphAnalysis'
import type { VoiceLang } from '../lib/voice/messages'

type SnapLanguage = 'en' | 'hi' | 'hinglish' | 'mr'
type ReadingLevel = 'simple' | 'standard' | 'exam'

interface SnapResult {
  title: string
  subject: string
  language: SnapLanguage
  reading_level: ReadingLevel
  plain_summary: string
  spoken_equations: { raw: string; spoken_text: string }[]
  graph_data: {
    title: string
    x_label: string
    x_unit: string
    y_label: string
    y_unit: string
    points: { x: number; y: number }[]
    trend_summary: string
  } | null
  diagram_nodes: {
    id: string
    label: string
    spatial_position: string
    role: string
    connections: string[]
  }[]
  practice_question: {
    prompt: string
    options: string[]
    answer: string | null
    explanation: string
    socratic_hint: string
  } | null
  verification_status: 'solver_verified' | 'vision_extracted_unverified'
  verification_note: string
  verified_solution: {
    problem_type: string
    answer: string
    summary: string
    units: string
    steps: { step: number; title: string; detail: string }[]
    verified: boolean
  } | null
  quality_warning: { code: string; message: string; width: number | null; height: number | null } | null
  image_info: { mime_type: string; size_bytes: number; width: number | null; height: number | null }
  provider: string
}

const ACCEPTED_TYPES = ['image/png', 'image/jpeg', 'image/webp']
const MAX_BYTES = 5 * 1024 * 1024

function buildGraphAnalysis(g: NonNullable<SnapResult['graph_data']>): GraphAnalysis {
  const xs = g.points.map((p) => p.x)
  const ys = g.points.map((p) => p.y)
  const xMin = Math.min(...xs)
  const xMax = Math.max(...xs)
  const yMin = Math.min(...ys)
  const yMax = Math.max(...ys)
  return {
    supported: g.points.length >= 2,
    title: g.title,
    xLabel: g.x_label || 'x',
    xUnit: g.x_unit || '',
    yLabel: g.y_label || 'y',
    yUnit: g.y_unit || '',
    shape: g.trend_summary || 'Extracted plotted points',
    interpretation: g.trend_summary ? [g.trend_summary] : [],
    keyPointsText: g.points.map((p, i) => `Point ${i + 1}: ${g.x_label} = ${p.x}, ${g.y_label} = ${p.y}`),
    points: g.points,
    segments: [],
    xRange: [xMin, xMax],
    yRange: [yMin, yMax],
    extrema: null,
    xIntercepts: [],
    increasingIntervals: [],
    decreasingIntervals: [],
    constantIntervals: [],
    verticalX: [],
    slopeUnit: g.y_unit && g.x_unit ? `${g.y_unit}/${g.x_unit}` : '',
  }
}

async function checkClientImageQuality(file: File): Promise<string | null> {
  if (typeof window === 'undefined' || typeof document === 'undefined' || typeof Image === 'undefined') return null
  const url = typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function' ? URL.createObjectURL(file) : null
  if (!url) return null
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('load failed'))
      el.src = url
    })
    if (img.width < 200 || img.height < 200) {
      return `Warning: This image is small (${img.width}×${img.height} px). A sharper, closer photo improves reading accuracy.`
    }
    const canvas = document.createElement('canvas')
    const w = Math.min(img.width, 64)
    const h = Math.min(img.height, 64)
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    ctx.drawImage(img, 0, 0, w, h)
    const data = ctx.getImageData(0, 0, w, h).data
    let sum = 0
    const count = w * h
    for (let i = 0; i < data.length; i += 4) {
      sum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]
    }
    const avg = sum / Math.max(1, count)
    if (avg < 35) {
      return 'Warning: This photo looks very dark. Please check room lighting and retake the photo for clearer extraction.'
    }
    return null
  } catch {
    return null
  } finally {
    if (url && typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(url)
  }
}

export default function SnapToStemPage() {
  const { user } = useAuth()
  const announce = useAnnounce()
  const [file, setFile] = useState<File | null>(null)
  const [language, setLanguage] = useState<SnapLanguage>(() => {
    const l: string | undefined = user?.explanation_language
    return l === 'hi' || l === 'hinglish' || l === 'mr' ? l : 'en'
  })
  const [readingLevel, setReadingLevel] = useState<ReadingLevel>('standard')
  const [clientWarning, setClientWarning] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [brailleBusy, setBrailleBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<SnapResult | null>(null)
  const [nodeIdx, setNodeIdx] = useState(0)
  const [showHint, setShowHint] = useState(false)
  const [showAnswer, setShowAnswer] = useState(false)

  const graphAnalysis = useMemo(() => {
    if (!result?.graph_data || result.graph_data.points.length < 2) return null
    return buildGraphAnalysis(result.graph_data)
  }, [result?.graph_data])

  const onFileChange = async (picked: File | null) => {
    setError(null)
    setClientWarning(null)
    setResult(null)
    setShowHint(false)
    setShowAnswer(false)
    setNodeIdx(0)
    if (!picked) {
      setFile(null)
      return
    }
    if (!ACCEPTED_TYPES.includes(picked.type)) {
      const msg = 'Unsupported file type. Please choose a PNG, JPEG, or WebP image.'
      setError(msg)
      announce(msg, 'assertive')
      setFile(null)
      return
    }
    if (picked.size > MAX_BYTES) {
      const msg = 'File is larger than 5 MB. Please upload a smaller image or compressed screenshot.'
      setError(msg)
      announce(msg, 'assertive')
      setFile(null)
      return
    }
    setFile(picked)
    announce(`Selected image ${picked.name}.`)
    const warn = await checkClientImageQuality(picked)
    if (warn) {
      setClientWarning(warn)
      announce(warn, 'assertive')
    }
  }

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!file) {
      const msg = 'Please select an image file first.'
      setError(msg)
      announce(msg, 'assertive')
      return
    }
    setBusy(true)
    setError(null)
    setResult(null)
    setShowHint(false)
    setShowAnswer(false)
    setNodeIdx(0)
    announce('Analyzing your STEM image. Please wait.')
    try {
      const form = new FormData()
      form.append('image', file)
      form.append('language', language)
      form.append('reading_level', readingLevel)
      const res = await fetch(apiUrl('/api/snap-to-stem/analyze'), {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'X-Requested-With': 'saarthi' },
        body: form,
      })
      if (!res.ok) {
        let detail = `Analysis failed (HTTP ${res.status}).`
        try {
          const body = await res.json()
          if (body?.detail) detail = String(body.detail)
        } catch { /* ignore */ }
        throw new Error(detail)
      }
      const data: SnapResult = await res.json()
      setResult(data)
      const badge = data.verification_status === 'solver_verified'
        ? 'Verified by deterministic STEM solver.'
        : 'AI Vision Extracted — verify with your teacher.'
      announce(`Analysis complete: ${data.title}. ${badge}`)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not analyze this image.'
      setError(msg)
      announce(msg, 'assertive')
    } finally {
      setBusy(false)
    }
  }

  const onReadAloud = () => {
    if (!result) return
    const eqText = result.spoken_equations.map((e) => e.spoken_text).join('. ')
    const full = `${result.title}. ${result.plain_summary}${eqText ? `. Equations: ${eqText}` : ''}`
    if (!speak(full, result.language as VoiceLang)) announce(full)
  }

  const onDownloadBraille = async () => {
    if (!result) return
    setBrailleBusy(true)
    setError(null)
    announce('Generating Braille BRF file.')
    try {
      const res = await fetch(apiUrl('/api/snap-to-stem/braille'), {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'saarthi' },
        body: JSON.stringify({
          title: result.title,
          plain_summary: result.plain_summary,
          spoken_equations: result.spoken_equations.map((eq) => eq.spoken_text),
          language: result.language,
        }),
      })
      if (!res.ok) {
        let detail = 'Could not generate Braille file.'
        try {
          const body = await res.json()
          if (body?.detail) detail = String(body.detail)
        } catch { /* ignore */ }
        throw new Error(detail)
      }
      const blob = new Blob([await res.arrayBuffer()], { type: 'application/octet-stream' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = 'saarthi-snap-stem.brf'
      a.hidden = true
      document.body.appendChild(a)
      a.click()
      a.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 5000)
      announce('Braille BRF file downloaded.')
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Braille export failed.'
      setError(msg)
      announce(msg, 'assertive')
    } finally {
      setBrailleBusy(false)
    }
  }

  const moveNode = (delta: number) => {
    if (!result || result.diagram_nodes.length === 0) return
    const next = (nodeIdx + delta + result.diagram_nodes.length) % result.diagram_nodes.length
    setNodeIdx(next)
    const n = result.diagram_nodes[next]
    const conn = n.connections.length ? ` Connected to: ${n.connections.join(', ')}.` : ''
    const msg = `Part ${next + 1} of ${result.diagram_nodes.length}: ${n.label}. Position: ${n.spatial_position}. Role: ${n.role}.${conn}`
    announce(msg)
    speak(msg, result.language as VoiceLang)
  }

  const onDiagramKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault()
      moveNode(1)
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault()
      moveNode(-1)
    }
  }

  return (
    <>
      <Breadcrumbs items={[{ label: 'Dashboard', to: '/' }, { label: 'Snap-to-STEM' }]} />
      <PageHeading title="Snap-to-STEM" eyebrow="Neuro-symbolic scan to accessible STEM">
        Snap-to-STEM
      </PageHeading>
      <p className="mb-6 text-lg text-muted max-w-3xl">
        Upload an NCERT textbook scan, worksheet photo, or diagram screenshot (PNG, JPEG, or WebP, max 5 MB) to convert it
        into screen-reader summaries, spoken equations, audio graphs, keyboard-navigable diagrams, and Braille (.brf).
      </p>

      <form onSubmit={onSubmit} className="atlas-panel p-5 sm:p-7 max-w-3xl space-y-5" noValidate>
        <div>
          <label htmlFor="snap-file" className="label text-lg">STEM image file</label>
          <p id="snap-file-hint" className="hint mb-2">
            Accepted formats: PNG, JPEG, or WebP up to 5 MB. Higher resolution and good lighting improve extraction accuracy.
          </p>
          <input
            id="snap-file"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            aria-describedby="snap-file-hint"
            className="field"
            onChange={(e) => void onFileChange(e.target.files?.[0] ?? null)}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="snap-lang" className="label">Output language</label>
            <select
              id="snap-lang"
              value={language}
              onChange={(e) => setLanguage(e.target.value as SnapLanguage)}
              className="field"
            >
              <option value="en">English</option>
              <option value="hi">Hindi</option>
              <option value="hinglish">Hinglish</option>
              <option value="mr">Marathi</option>
            </select>
          </div>
          <div>
            <label htmlFor="snap-level" className="label">Reading level</label>
            <select
              id="snap-level"
              value={readingLevel}
              onChange={(e) => setReadingLevel(e.target.value as ReadingLevel)}
              className="field"
            >
              <option value="simple">Simple</option>
              <option value="standard">Standard</option>
              <option value="exam">Exam</option>
            </select>
          </div>
        </div>

        {clientWarning && (
          <p role="alert" className="notice notice-warn">{clientWarning}</p>
        )}
        {error && (
          <p role="alert" className="notice notice-err">{error}</p>
        )}

        <div className="flex flex-wrap gap-3">
          <button type="submit" disabled={busy} aria-disabled={busy} className="btn btn-primary">
            {busy ? 'Analyzing image…' : 'Analyze image'}
          </button>
        </div>
      </form>

      {result && (
        <section aria-labelledby="snap-result-h" className="mt-8 space-y-6 max-w-4xl">
          <div className="atlas-panel p-5 sm:p-7 space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <h2 id="snap-result-h" className="h2 !mb-0 mr-auto">{result.title}</h2>
              <span
                role="status"
                className={
                  result.verification_status === 'solver_verified'
                    ? 'badge badge-ok'
                    : 'badge badge-warn'
                }
              >
                {result.verification_status === 'solver_verified'
                  ? 'Verified by Deterministic STEM Solver'
                  : 'AI Vision Extracted — Verify with Teacher'}
              </span>
            </div>

            <p className="text-sm text-muted">{result.verification_note}</p>

            {result.quality_warning && (
              <p role="alert" className="notice notice-warn">{result.quality_warning.message}</p>
            )}

            <div className="space-y-2">
              <h3 className="font-semibold">Spoken summary</h3>
              <p className="leading-relaxed">{result.plain_summary}</p>
            </div>

            {result.spoken_equations.length > 0 && (
              <div className="space-y-2">
                <h3 className="font-semibold">Spoken equations</h3>
                <ul className="prose-list">
                  {result.spoken_equations.map((eq, i) => (
                    <li key={i}>
                      <span className="font-mono">{eq.raw}</span> — <span>{eq.spoken_text}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex flex-wrap gap-3 pt-2">
              <button type="button" className="btn btn-outline btn-sm" onClick={onReadAloud}>
                Read Aloud
              </button>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                disabled={brailleBusy}
                onClick={() => void onDownloadBraille()}
              >
                {brailleBusy ? 'Preparing BRF…' : 'Download Braille (.brf)'}
              </button>
            </div>
          </div>

          {result.verified_solution && (
            <div className="atlas-panel p-5 sm:p-7 space-y-3" aria-labelledby="snap-sol-h">
              <h3 id="snap-sol-h" className="h2 !mb-0">Verified deterministic solution</h3>
              <p className="font-semibold">
                Answer: {result.verified_solution.answer} {result.verified_solution.units}
              </p>
              <p>{result.verified_solution.summary}</p>
              <ol className="list-decimal list-inside space-y-1 text-sm">
                {result.verified_solution.steps.map((st) => (
                  <li key={st.step}>
                    <strong>{st.title}:</strong> {st.detail}
                  </li>
                ))}
              </ol>
            </div>
          )}

          {graphAnalysis && (
            <div className="atlas-panel p-5 sm:p-7 space-y-3" aria-labelledby="snap-graph-h">
              <h3 id="snap-graph-h" className="h2 !mb-0">Audio graph exploration</h3>
              <AudioGraphSonifyControls analysis={graphAnalysis} />
            </div>
          )}

          {result.diagram_nodes.length > 0 && (
            <div
              className="atlas-panel p-5 sm:p-7 space-y-3"
              aria-labelledby="snap-diag-h"
              tabIndex={0}
              onKeyDown={onDiagramKey}
            >
              <h3 id="snap-diag-h" className="h2 !mb-0">Keyboard spatial diagram explorer</h3>
              <p className="text-sm text-muted">
                Use Arrow Left/Up and Arrow Right/Down keys or the buttons below to inspect each component.
              </p>
              <div className="card-soft p-4 space-y-1" role="status" aria-live="polite">
                <p className="font-semibold">
                  Part {nodeIdx + 1} of {result.diagram_nodes.length}: {result.diagram_nodes[nodeIdx].label}
                </p>
                <p>Spatial position: {result.diagram_nodes[nodeIdx].spatial_position}</p>
                <p>Role: {result.diagram_nodes[nodeIdx].role}</p>
                {result.diagram_nodes[nodeIdx].connections.length > 0 && (
                  <p>Connected to: {result.diagram_nodes[nodeIdx].connections.join(', ')}</p>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn btn-outline btn-sm" onClick={() => moveNode(-1)}>
                  Previous part
                </button>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => moveNode(1)}>
                  Next part
                </button>
              </div>
            </div>
          )}

          {result.practice_question && (
            <div className="atlas-panel p-5 sm:p-7 space-y-3" aria-labelledby="snap-q-h">
              <h3 id="snap-q-h" className="h2 !mb-0">Extracted practice question (zero-spoiler)</h3>
              <p>{result.practice_question.prompt}</p>
              {result.practice_question.options.length > 0 && (
                <ul className="prose-list">
                  {result.practice_question.options.map((opt, idx) => (
                    <li key={idx}>{opt}</li>
                  ))}
                </ul>
              )}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => {
                    setShowHint(true)
                    if (result.practice_question?.socratic_hint) announce(result.practice_question.socratic_hint)
                  }}
                >
                  Show Socratic hint
                </button>
                {result.practice_question.answer && (
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => setShowAnswer((v) => !v)}
                  >
                    {showAnswer ? 'Hide answer & explanation' : 'Show answer & explanation'}
                  </button>
                )}
              </div>
              {showHint && result.practice_question.socratic_hint && (
                <p role="status" className="notice notice-info">
                  <strong>Hint (no spoiler):</strong> {result.practice_question.socratic_hint}
                </p>
              )}
              {showAnswer && result.practice_question.answer && (
                <div className="card-soft p-4 space-y-1">
                  <p className="font-semibold">Answer: {result.practice_question.answer}</p>
                  {result.practice_question.explanation && <p>{result.practice_question.explanation}</p>}
                </div>
              )}
            </div>
          )}
        </section>
      )}
    </>
  )
}
