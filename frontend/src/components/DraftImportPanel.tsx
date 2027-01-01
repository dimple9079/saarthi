import { useState } from 'react'
import { api, ApiError } from '../lib/api'
import { useAnnounce } from '../lib/a11y'

interface ImportResult {
  imported: boolean
  chapter_id: number
  chapter_title: string
  status: string
  topics_created: number
  topics_skipped: number
  questions_created: number
  questions_skipped: number
}

function validateClientJson(raw: string): { ok: true; data: Record<string, unknown> } | { ok: false; error: string } {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return { ok: false, error: 'Package JSON could not be parsed. Check commas, quotes, and brackets.' }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Draft package must be a JSON object.' }
  }
  const obj = parsed as Record<string, unknown>
  if (obj.status === 'approved') {
    return { ok: false, error: 'Draft imports cannot specify status="approved". Use "draft" or "review".' }
  }
  if (!obj.subject || !obj.class_level || !obj.chapter_title || !obj.provenance) {
    return { ok: false, error: 'Required fields missing: subject, class_level, chapter_title, and provenance.' }
  }
  if (!Array.isArray(obj.topics) || obj.topics.length === 0) {
    return { ok: false, error: 'Include at least one topic in the topics array.' }
  }
  for (let i = 0; i < obj.topics.length; i++) {
    const t = obj.topics[i] as Record<string, unknown>
    if (t && t.status === 'approved') {
      return { ok: false, error: `Topic ${i + 1} cannot specify status="approved".` }
    }
  }
  return { ok: true, data: obj }
}

/**
 * Reviewer-only draft package import interface calling POST /api/review/import-draft.
 * Persists strictly as DRAFT — never auto-approves or exposes content to students.
 */
export function DraftImportPanel({ onImported }: { onImported?: (res: ImportResult) => void }) {
  const announce = useAnnounce()
  const [jsonText, setJsonText] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [result, setResult] = useState<ImportResult | null>(null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    setErr(null)
    setResult(null)
    const check = validateClientJson(jsonText)
    if (!check.ok) {
      setErr(check.error)
      announce(check.error, 'assertive')
      return
    }
    setBusy(true)
    try {
      const res = await api.post<ImportResult>('/api/review/import-draft', check.data)
      setResult(res)
      const msg = `Imported into ${res.chapter_title} as ${res.status}: ${res.topics_created} topic(s) created, ${res.topics_skipped} skipped, ${res.questions_created} question(s) created, ${res.questions_skipped} skipped.`
      announce(msg)
      onImported?.(res)
    } catch (error) {
      const msg = error instanceof ApiError ? error.message : 'Draft import failed. Nothing was approved.'
      setErr(msg)
      announce(msg, 'assertive')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-labelledby="draft-import-heading" className="atlas-panel p-5 sm:p-6">
      <h2 id="draft-import-heading" className="h2">Import draft chapter package</h2>
      <p className="hint mb-3">
        Paste a validated ChapterDraftPackage JSON. Imported topics and questions are persisted strictly as <strong>draft</strong> and never exposed to students until independently approved.
      </p>
      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <label htmlFor="draft-pkg-json" className="label">ChapterDraftPackage JSON</label>
          <textarea
            id="draft-pkg-json"
            className="field font-mono text-xs"
            rows={8}
            placeholder='{"subject":"physics","class_level":11,"chapter_title":"Laws of Motion","provenance":"...","status":"draft","topics":[...],"questions":[...]}'
            value={jsonText}
            onChange={(e) => setJsonText(e.target.value)}
          />
        </div>
        <button type="submit" disabled={busy} aria-disabled={busy} className="btn btn-primary btn-sm">
          {busy ? 'Importing draft…' : 'Validate & import as draft'}
        </button>
      </form>
      {err && <p role="alert" className="notice notice-bad mt-3 text-sm">{err}</p>}
      {result && (
        <p role="status" aria-live="polite" className="notice notice-ok mt-3 text-sm">
          Imported into <strong>{result.chapter_title}</strong> (status: <strong>{result.status}</strong>) — {result.topics_created} topic(s) created, {result.topics_skipped} skipped; {result.questions_created} question(s) created, {result.questions_skipped} skipped.
        </p>
      )}
    </section>
  )
}
