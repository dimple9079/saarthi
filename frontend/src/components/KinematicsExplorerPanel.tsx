import { useMemo, useState } from 'react'
import { useAnnounce } from '../lib/a11y'
import {
  compareKinematics,
  computeKinematics,
  toGraphAnalysis,
  validateKinematicsParams,
  type KinematicsResult,
} from '../lib/kinematicsSim'
import { AudioGraphSonifyControls } from './AudioGraphSonifyControls'
import { playCauseEffectCue } from '../lib/voice/audioSonify'

const DEFAULT_PARAMS = { x0: '0', u: '10', a: '-2', tMax: '8' }

export function KinematicsExplorerPanel() {
  const announce = useAnnounce()
  const [x0, setX0] = useState(DEFAULT_PARAMS.x0)
  const [u, setU] = useState(DEFAULT_PARAMS.u)
  const [a, setA] = useState(DEFAULT_PARAMS.a)
  const [tMax, setTMax] = useState(DEFAULT_PARAMS.tMax)
  const [graphKind, setGraphKind] = useState<'position' | 'velocity'>('position')
  const [err, setErr] = useState<string | null>(null)
  const [result, setResult] = useState<KinematicsResult>(() =>
    computeKinematics({ x0: 0, u: 10, a: -2, tMax: 8, samples: 8 }),
  )
  const [prevResult, setPrevResult] = useState<KinematicsResult | null>(null)

  const analysis = useMemo(() => toGraphAnalysis(result, graphKind), [result, graphKind])
  const comparison = useMemo(
    () => (prevResult ? compareKinematics(prevResult, result) : null),
    [prevResult, result],
  )

  function updateSim(e: React.FormEvent) {
    e.preventDefault()
    const parsed = { x0: Number(x0), u: Number(u), a: Number(a), tMax: Number(tMax), samples: 8 }
    const msg = validateKinematicsParams(parsed)
    if (msg) {
      setErr(msg)
      announce(msg, 'assertive')
      return
    }
    setErr(null)
    const next = computeKinematics(parsed)
    const prevV = result.finalVelocity
    const nextV = next.finalVelocity
    playCauseEffectCue(Math.abs(nextV - prevV) < 1e-6 ? 'flat' : nextV > prevV ? 'up' : 'down')
    setPrevResult(result)
    setResult(next)
    const cmp = compareKinematics(result, next)
    announce(`${next.summary} ${cmp}`)
  }

  function resetSim() {
    setX0(DEFAULT_PARAMS.x0)
    setU(DEFAULT_PARAMS.u)
    setA(DEFAULT_PARAMS.a)
    setTMax(DEFAULT_PARAMS.tMax)
    setErr(null)
    setPrevResult(null)
    const next = computeKinematics({ x0: 0, u: 10, a: -2, tMax: 8, samples: 8 })
    setResult(next)
    announce(`Reset simulation. ${next.summary}`)
  }

  return (
    <section aria-labelledby="kin-explorer-heading" className="mb-8 atlas-panel p-5 sm:p-6">
      <h2 id="kin-explorer-heading" className="h2">Interactive 1D Kinematics Explorer</h2>
      <p className="hint mb-4">
        Explore straight-line motion using x(t) = x₀ + ut + ½at² and v(t) = u + at.
        Viewing or changing a simulation never counts as demonstrated mastery.
      </p>

      {err && <p role="alert" className="notice notice-bad mb-3">{err}</p>}

      <form onSubmit={updateSim} className="space-y-3 mb-4">
        <div className="grid gap-3 sm:grid-cols-4">
          <div>
            <label htmlFor="kin-x0" className="label">Initial position x₀ (m)</label>
            <input id="kin-x0" className="field" value={x0} onChange={(e) => setX0(e.target.value)} />
          </div>
          <div>
            <label htmlFor="kin-u" className="label">Initial velocity u (m/s)</label>
            <input id="kin-u" className="field" value={u} onChange={(e) => setU(e.target.value)} />
          </div>
          <div>
            <label htmlFor="kin-a" className="label">Acceleration a (m/s²)</label>
            <input id="kin-a" className="field" value={a} onChange={(e) => setA(e.target.value)} />
          </div>
          <div>
            <label htmlFor="kin-tmax" className="label">Duration t_max (s)</label>
            <input id="kin-tmax" className="field" value={tMax} onChange={(e) => setTMax(e.target.value)} />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="submit" className="btn btn-primary btn-sm">Update simulation</button>
          <button type="button" className="btn btn-outline btn-sm" onClick={resetSim}>Reset simulation</button>
          <button
            type="button"
            className={`btn btn-sm ${graphKind === 'position' ? 'btn-dark' : 'btn-outline'}`}
            aria-pressed={graphKind === 'position'}
            onClick={() => { setGraphKind('position'); announce('Switched audio graph to position-time x(t).') }}
          >
            Position–time x(t)
          </button>
          <button
            type="button"
            className={`btn btn-sm ${graphKind === 'velocity' ? 'btn-dark' : 'btn-outline'}`}
            aria-pressed={graphKind === 'velocity'}
            onClick={() => { setGraphKind('velocity'); announce('Switched audio graph to velocity-time v(t).') }}
          >
            Velocity–time v(t)
          </button>
        </div>
      </form>

      <p role="status" aria-live="polite" className="notice notice-info mb-3 text-sm">
        {result.summary}
      </p>

      {comparison && (
        <p role="status" aria-live="polite" className="notice notice-ok mb-3 text-sm">
          {comparison}
        </p>
      )}

      <AudioGraphSonifyControls analysis={analysis} />

      <div className="table-wrap mb-3" tabIndex={0} role="region" aria-label="1D kinematics simulation samples">
        <table className="w-full border-collapse text-sm">
          <caption className="text-left font-semibold p-2">Sampled 1D motion table ({result.samples.length} points)</caption>
          <thead>
            <tr>
              <th scope="col" className="text-left p-2 bg-[var(--bg-2)]">t (s)</th>
              <th scope="col" className="text-left p-2 bg-[var(--bg-2)]">x (m)</th>
              <th scope="col" className="text-left p-2 bg-[var(--bg-2)]">v (m/s)</th>
              <th scope="col" className="text-left p-2 bg-[var(--bg-2)]">a (m/s²)</th>
            </tr>
          </thead>
          <tbody>
            {result.samples.map((s, i) => (
              <tr key={i}>
                <td className="p-2 border-t border-[var(--line-soft)] font-mono">{s.t}</td>
                <td className="p-2 border-t border-[var(--line-soft)] font-mono">{s.x}</td>
                <td className="p-2 border-t border-[var(--line-soft)] font-mono">{s.v}</td>
                <td className="p-2 border-t border-[var(--line-soft)] font-mono">{s.a}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="hint text-xs">
        Assumptions: {result.assumptions.join('; ')}.
      </p>
    </section>
  )
}
