import { useState } from 'react'
import { useAnnounce } from '../lib/a11y'
import { computeAtwoodFbd, computeInclinedFbd } from '../lib/fbdModel'
import { playCauseEffectCue } from '../lib/voice/audioSonify'

/**
 * Accessible Free-Body Diagram (FBD) Explorer for Newton's Laws (Class XI).
 *
 * REVIEW-ONLY PREVIEW:
 * Chapter 4 (Laws of Motion) currently has no approved topics in PostgreSQL.
 * This component is intentionally NOT mounted in student TopicPage navigation.
 */
export function FreeBodyDiagramPanel() {
  const announce = useAnnounce()
  const [system, setSystem] = useState<'inclined' | 'atwood'>('inclined')
  const [mass, setMass] = useState('10')
  const [angle, setAngle] = useState('30')
  const [mu, setMu] = useState('0.2')
  const [m1, setM1] = useState('6')
  const [m2, setM2] = useState('4')
  const [gravity, setGravity] = useState('9.8')
  const [selectedForceIdx, setSelectedForceIdx] = useState(0)
  const [err, setErr] = useState<string | null>(null)
  const [summaryText, setSummaryText] = useState<string>('')
  const [forces, setForces] = useState(() => computeInclinedFbd(10, 30, 0.2, 9.8).forces)
  const [assumptions, setAssumptions] = useState(() => computeInclinedFbd(10, 30, 0.2, 9.8).assumptions)

  function recalculate(e: React.FormEvent) {
    e.preventDefault()
    setErr(null)
    try {
      const gVal = Number(gravity)
      if (system === 'inclined') {
        const res = computeInclinedFbd(Number(mass), Number(angle), Number(mu), gVal)
        playCauseEffectCue(res.accelerationMs2 > 0 ? 'up' : 'flat')
        setForces(res.forces)
        setAssumptions(res.assumptions)
        setSummaryText(res.summary)
        setSelectedForceIdx(0)
        announce(res.summary)
      } else {
        const res = computeAtwoodFbd(Number(m1), Number(m2), gVal)
        playCauseEffectCue(Math.abs(res.accelerationMs2) > 1e-6 ? 'up' : 'flat')
        setForces(res.forces)
        setAssumptions(res.assumptions)
        setSummaryText(res.summary)
        setSelectedForceIdx(0)
        announce(res.summary)
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Invalid force parameters.'
      setErr(msg)
      announce(msg, 'assertive')
    }
  }

  const activeForce = forces[selectedForceIdx] ?? forces[0]

  return (
    <section aria-labelledby="fbd-heading" className="atlas-panel p-5 sm:p-6">
      <p className="notice notice-info text-xs mb-3">
        Review-required preview: Laws of Motion is not yet approved for student publication.
      </p>
      <h2 id="fbd-heading" className="h2">Accessible Free-Body Diagram Explorer</h2>

      {err && <p role="alert" className="notice notice-bad mb-3">{err}</p>}

      <form onSubmit={recalculate} className="space-y-3 mb-4">
        <div className="flex flex-wrap gap-2">
          <button type="button" className={`btn btn-sm ${system === 'inclined' ? 'btn-dark' : 'btn-outline'}`} onClick={() => setSystem('inclined')}>
            Inclined plane &amp; friction
          </button>
          <button type="button" className={`btn btn-sm ${system === 'atwood' ? 'btn-dark' : 'btn-outline'}`} onClick={() => setSystem('atwood')}>
            Atwood machine (connected bodies)
          </button>
        </div>

        {system === 'inclined' ? (
          <div className="grid gap-3 sm:grid-cols-3">
            <div><label htmlFor="fbd-m" className="label">Mass (kg)</label><input id="fbd-m" className="field" value={mass} onChange={(e) => setMass(e.target.value)} /></div>
            <div><label htmlFor="fbd-ang" className="label">Incline angle (deg)</label><input id="fbd-ang" className="field" value={angle} onChange={(e) => setAngle(e.target.value)} /></div>
            <div><label htmlFor="fbd-mu" className="label">Friction μ (μ_s = μ_k)</label><input id="fbd-mu" className="field" value={mu} onChange={(e) => setMu(e.target.value)} /></div>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            <div><label htmlFor="fbd-m1" className="label">Mass m₁ (kg)</label><input id="fbd-m1" className="field" value={m1} onChange={(e) => setM1(e.target.value)} /></div>
            <div><label htmlFor="fbd-m2" className="label">Mass m₂ (kg)</label><input id="fbd-m2" className="field" value={m2} onChange={(e) => setM2(e.target.value)} /></div>
          </div>
        )}
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label htmlFor="fbd-g" className="label">Gravity g (m/s²)</label>
            <select id="fbd-g" className="field" value={gravity} onChange={(e) => setGravity(e.target.value)}>
              <option value="9.8">9.8 m/s² (standard)</option>
              <option value="10">10 m/s² (exam approximation)</option>
            </select>
          </div>
          <button type="submit" className="btn btn-primary btn-sm">Recalculate forces</button>
        </div>
      </form>

      {summaryText && <p role="status" aria-live="polite" className="notice notice-ok text-sm mb-3">{summaryText}</p>}

      <div className="flex flex-wrap items-center gap-2 mb-3">
        <button type="button" className="btn btn-outline btn-sm" disabled={selectedForceIdx <= 0} onClick={() => {
          const prev = Math.max(0, selectedForceIdx - 1)
          setSelectedForceIdx(prev)
          announce(`${forces[prev].name}: ${forces[prev].magnitudeN} N, ${forces[prev].direction}. ${forces[prev].explanation}`)
        }}>
          Previous force
        </button>
        <button type="button" className="btn btn-outline btn-sm" disabled={selectedForceIdx >= forces.length - 1} onClick={() => {
          const next = Math.min(forces.length - 1, selectedForceIdx + 1)
          setSelectedForceIdx(next)
          announce(`${forces[next].name}: ${forces[next].magnitudeN} N, ${forces[next].direction}. ${forces[next].explanation}`)
        }}>
          Next force
        </button>
      </div>

      {activeForce && (
        <div role="status" aria-live="polite" className="card-soft p-3 mb-3 text-sm">
          <p className="font-semibold">{activeForce.name}</p>
          <p>Magnitude: {activeForce.magnitudeN} N · Direction: {activeForce.direction}</p>
          <p className="font-mono text-xs mt-1">Parallel: {activeForce.parallelComponentN} N · Perpendicular: {activeForce.perpendicularComponentN} N</p>
          <p className="hint mt-1">{activeForce.explanation}</p>
        </div>
      )}

      <div className="table-wrap mb-3" tabIndex={0} role="region" aria-label="Free-body force components">
        <table className="w-full border-collapse text-sm">
          <caption className="text-left font-semibold p-2">All forces acting on the system ({forces.length})</caption>
          <thead>
            <tr>
              <th scope="col" className="text-left p-2 bg-[var(--bg-2)]">Force</th>
              <th scope="col" className="text-left p-2 bg-[var(--bg-2)]">Magnitude (N)</th>
              <th scope="col" className="text-left p-2 bg-[var(--bg-2)]">Direction</th>
              <th scope="col" className="text-left p-2 bg-[var(--bg-2)]">∥ (N)</th>
              <th scope="col" className="text-left p-2 bg-[var(--bg-2)]">⊥ (N)</th>
            </tr>
          </thead>
          <tbody>
            {forces.map((f) => (
              <tr key={f.id}>
                <td className="p-2 border-t border-[var(--line-soft)]">{f.name}</td>
                <td className="p-2 border-t border-[var(--line-soft)] font-mono">{f.magnitudeN}</td>
                <td className="p-2 border-t border-[var(--line-soft)]">{f.direction}</td>
                <td className="p-2 border-t border-[var(--line-soft)] font-mono">{f.parallelComponentN}</td>
                <td className="p-2 border-t border-[var(--line-soft)] font-mono">{f.perpendicularComponentN}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="hint text-xs">Assumptions: {assumptions.join('; ')}.</p>
    </section>
  )
}
