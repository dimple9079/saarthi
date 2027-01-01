import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { PageHeading, useAnnounce } from '../lib/a11y'
import { api, ApiError } from '../lib/api'
import { usePageCommands, useVoiceContext } from '../lib/voice/VoiceProvider'

interface StemStep {
  index: number
  label: string
  expression: string
  explanation: string
}

interface StemSolution {
  subject: 'mathematics' | 'physics' | 'chemistry' | 'biology' | 'graph'
  problem_type: string
  answer: string
  unit: string | null
  spoken_summary: string
  steps: StemStep[]
  data: Record<string, unknown>
  warnings: string[]
  verified: boolean
  source: string
}

interface Capabilities {
  source: string
  subjects: Record<string, string[]>
}

const LABELS: Record<string, { subject: string; label: string }> = {
  math_expression: { subject: 'Mathematics', label: 'Spoken / typed expression' },
  math_quadratic: { subject: 'Mathematics', label: 'Linear / quadratic equation' },
  math_derivative: { subject: 'Mathematics', label: 'Polynomial derivative & slope' },
  matrix_multiply: { subject: 'Mathematics', label: 'Matrix multiplication (A × B)' },
  physics_kinematics: { subject: 'Physics', label: 'Kinematics (SI units)' },
  physics_ohms_law: { subject: 'Physics', label: "Ohm's Law & power" },
  physics_force: { subject: 'Physics', label: "Newton's Second Law (F = ma)" },
  chemistry_balance: { subject: 'Chemistry', label: 'Balance chemical equation' },
  chemistry_half_life: { subject: 'Chemistry', label: 'Kinetics half-life (order 0 / 1)' },
  biology_punnett: { subject: 'Biology', label: 'Mendelian monohybrid Punnett square' },
  graph_analyze: { subject: 'Graph', label: 'Graph & point-series analysis' },
}

export default function StemLabPage() {
  const announce = useAnnounce()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const [caps, setCaps] = useState<Capabilities | null>(null)
  const [problemType, setProblemType] = useState<string>(searchParams.get('type') || 'math_quadratic')
  const [solution, setSolution] = useState<StemSolution | null>(null)
  const [stepIdx, setStepIdx] = useState(0)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  // Form states (no invented defaults that silently submit wrong assumptions).
  const [expression, setExpression] = useState('three plus five times two')
  const [a, setA] = useState('1')
  const [b, setB] = useState('-5')
  const [c, setC] = useState('6')
  const [coefficients, setCoefficients] = useState('5, -3, 2')
  const [evalAt, setEvalAt] = useState('4')
  const [matrixAText, setMatrixAText] = useState('1, 2; 3, 4')
  const [matrixBText, setMatrixBText] = useState('5, 6; 7, 8')
  const [u, setU] = useState('0')
  const [v, setV] = useState('')
  const [acc, setAcc] = useState('2')
  const [t, setT] = useState('5')
  const [voltage, setVoltage] = useState('12')
  const [current, setCurrent] = useState('')
  const [resistance, setResistance] = useState('4')
  const [massKg, setMassKg] = useState('5')
  const [accelForce, setAccelForce] = useState('3')
  const [equation, setEquation] = useState('Ca(OH)2 + H3PO4 -> Ca3(PO4)2 + H2O')
  const [order, setOrder] = useState('1')
  const [rateConst, setRateConst] = useState('0.693')
  const [initConc, setInitConc] = useState('')
  const [parent1, setParent1] = useState('Tt')
  const [parent2, setParent2] = useState('Tt')
  const [pointsText, setPointsText] = useState('0,0; 1,2; 2,4; 3,6')
  const [xLabel, setXLabel] = useState('t')
  const [yLabel, setYLabel] = useState('v')

  useVoiceContext({ page: 'stem' })

  useEffect(() => {
    api.get<Capabilities>('/api/stem/capabilities')
      .then(setCaps)
      .catch(() => setErr('Could not load STEM solver capabilities.'))
  }, [])

  useEffect(() => {
    const requested = searchParams.get('type')
    if (requested && LABELS[requested] && requested !== problemType) {
      setProblemType(requested)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams])

  const supportedTypes = caps
    ? Object.values(caps.subjects).flat()
    : Object.keys(LABELS)

  const numOrNull = (s: string) => {
    const trimmed = s.trim()
    if (!trimmed) return null
    const n = Number(trimmed)
    return Number.isFinite(n) ? n : NaN
  }

  function buildPayload(): Record<string, unknown> {
    switch (problemType) {
      case 'math_expression':
        return { problem_type: problemType, expression }
      case 'math_quadratic':
        return { problem_type: problemType, a: numOrNull(a), b: numOrNull(b), c: numOrNull(c) }
      case 'math_derivative':
        return {
          problem_type: problemType,
          coefficients: coefficients.split(',').map((x) => Number(x.trim())).filter((n) => Number.isFinite(n)),
          evaluate_at: numOrNull(evalAt),
        }
      case 'matrix_multiply': {
        const parseMatrix = (text: string) => text
          .split(';')
          .map((row) => row.trim())
          .filter(Boolean)
          .map((row) => row.split(',').map((val) => Number(val.trim())))
        return {
          problem_type: problemType,
          matrix_a: parseMatrix(matrixAText),
          matrix_b: parseMatrix(matrixBText),
        }
      }
      case 'physics_kinematics':
        return { problem_type: problemType, u: numOrNull(u), v: numOrNull(v), a: numOrNull(acc), t: numOrNull(t) }
      case 'physics_ohms_law':
        return { problem_type: problemType, voltage: numOrNull(voltage), current: numOrNull(current), resistance: numOrNull(resistance) }
      case 'physics_force':
        return { problem_type: problemType, mass_kg: numOrNull(massKg), acceleration_ms2: numOrNull(accelForce) }
      case 'chemistry_balance':
        return { problem_type: problemType, equation }
      case 'chemistry_half_life':
        return { problem_type: problemType, order: Number(order), rate_constant: numOrNull(rateConst), initial_conc: numOrNull(initConc) }
      case 'biology_punnett':
        return { problem_type: problemType, parent1, parent2 }
      case 'graph_analyze': {
        const points = pointsText
          .split(';')
          .map((pair) => pair.trim())
          .filter(Boolean)
          .map((pair) => {
            const [px, py] = pair.split(',').map((z) => Number(z.trim()))
            return [px, py] as [number, number]
          })
        return { problem_type: problemType, points, x_label: xLabel || 'x', y_label: yLabel || 'y' }
      }
      default:
        return { problem_type: problemType }
    }
  }

  async function handleSolve(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setErr(null)
    try {
      const payload = buildPayload()
      const res = await api.post<StemSolution>('/api/stem/solve', payload)
      setSolution(res)
      setStepIdx(0)
      announce(`Solved deterministically. ${res.spoken_summary}`)
    } catch (error) {
      const msg = error instanceof ApiError ? error.message : 'Could not solve this problem.'
      setErr(msg)
      announce(msg, 'assertive')
    } finally {
      setBusy(false)
    }
  }

  const speakStep = (idx: number) => {
    if (!solution || !solution.steps[idx]) return ''
    const st = solution.steps[idx]
    const msg = `Step ${st.index} of ${solution.steps.length}: ${st.label}. ${st.expression}. ${st.explanation}`
    announce(msg)
    return msg
  }

  usePageCommands({
    next_section: () => {
      if (!solution || stepIdx >= solution.steps.length - 1) return 'You are on the last derivation step.'
      const next = stepIdx + 1
      setStepIdx(next)
      return speakStep(next)
    },
    previous_section: () => {
      if (!solution || stepIdx <= 0) return 'You are on the first derivation step.'
      const prev = stepIdx - 1
      setStepIdx(prev)
      return speakStep(prev)
    },
    repeat: () => {
      if (!solution) return 'Solve a STEM problem first to hear its steps.'
      return speakStep(stepIdx)
    },
  })

  const askAiTeacher = () => {
    if (!solution) return
    const q = `Please explain this verified ${solution.subject} solution step by step without changing the computed answer (${solution.answer}): ${solution.spoken_summary}`
    navigate(`/ask?${new URLSearchParams({ voice_q: q, request: String(Date.now()) }).toString()}`)
  }

  return (
    <>
      <PageHeading title="STEM Lab" eyebrow="Deterministic solvers · step-by-step · zero eval">
        STEM Lab
      </PageHeading>
      <p className="hint max-w-3xl mb-6">
        Computations run through SAARTHI&apos;s validated deterministic solvers (Mathematics, Physics, Chemistry, Biology, and Graph Intelligence). Viewing a solution never counts as demonstrated mastery.
      </p>

      {err && <div role="alert" className="notice notice-bad mb-4 max-w-3xl">{err}</div>}

      <section aria-labelledby="stem-form-heading" className="atlas-panel p-5 sm:p-6 mb-8 max-w-3xl">
        <h2 id="stem-form-heading" className="h2">Choose a solver</h2>
        <form onSubmit={handleSolve} className="space-y-4">
          <div>
            <label htmlFor="stem-type" className="label">Problem type</label>
            <select
              id="stem-type"
              className="field"
              value={problemType}
              onChange={(e) => {
                setProblemType(e.target.value)
                setSearchParams({ type: e.target.value }, { replace: true })
                setSolution(null)
                setErr(null)
              }}
            >
              {supportedTypes.map((key) => (
                <option key={key} value={key}>
                  {LABELS[key] ? `${LABELS[key].subject} — ${LABELS[key].label}` : key}
                </option>
              ))}
            </select>
          </div>

          {problemType === 'math_expression' && (
            <div>
              <label htmlFor="stem-expr" className="label">Spoken or typed expression</label>
              <input id="stem-expr" className="field" value={expression} onChange={(e) => setExpression(e.target.value)} />
            </div>
          )}

          {problemType === 'math_quadratic' && (
            <div className="grid gap-3 sm:grid-cols-3">
              <div><label htmlFor="q-a" className="label">a (x² coeff)</label><input id="q-a" className="field" value={a} onChange={(e) => setA(e.target.value)} /></div>
              <div><label htmlFor="q-b" className="label">b (x coeff)</label><input id="q-b" className="field" value={b} onChange={(e) => setB(e.target.value)} /></div>
              <div><label htmlFor="q-c" className="label">c (constant)</label><input id="q-c" className="field" value={c} onChange={(e) => setC(e.target.value)} /></div>
            </div>
          )}

          {problemType === 'math_derivative' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div><label htmlFor="d-coeffs" className="label">Coefficients (ascending: c0, c1, c2...)</label><input id="d-coeffs" className="field" value={coefficients} onChange={(e) => setCoefficients(e.target.value)} /></div>
              <div><label htmlFor="d-at" className="label">Evaluate slope at x (optional)</label><input id="d-at" className="field" value={evalAt} onChange={(e) => setEvalAt(e.target.value)} /></div>
            </div>
          )}

          {problemType === 'matrix_multiply' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="m-a" className="label">Matrix A (rows separated by ; and entries by ,)</label>
                <input id="m-a" className="field" value={matrixAText} onChange={(e) => setMatrixAText(e.target.value)} />
              </div>
              <div>
                <label htmlFor="m-b" className="label">Matrix B (rows separated by ; and entries by ,)</label>
                <input id="m-b" className="field" value={matrixBText} onChange={(e) => setMatrixBText(e.target.value)} />
              </div>
            </div>
          )}

          {problemType === 'physics_kinematics' && (
            <div className="grid gap-3 sm:grid-cols-4">
              <div><label htmlFor="k-u" className="label">u (m/s)</label><input id="k-u" className="field" value={u} onChange={(e) => setU(e.target.value)} /></div>
              <div><label htmlFor="k-v" className="label">v (m/s)</label><input id="k-v" className="field" value={v} onChange={(e) => setV(e.target.value)} /></div>
              <div><label htmlFor="k-a" className="label">a (m/s²)</label><input id="k-a" className="field" value={acc} onChange={(e) => setAcc(e.target.value)} /></div>
              <div><label htmlFor="k-t" className="label">t (s)</label><input id="k-t" className="field" value={t} onChange={(e) => setT(e.target.value)} /></div>
            </div>
          )}

          {problemType === 'physics_ohms_law' && (
            <div className="grid gap-3 sm:grid-cols-3">
              <div><label htmlFor="o-v" className="label">Voltage (V)</label><input id="o-v" className="field" value={voltage} onChange={(e) => setVoltage(e.target.value)} /></div>
              <div><label htmlFor="o-i" className="label">Current (A)</label><input id="o-i" className="field" value={current} onChange={(e) => setCurrent(e.target.value)} /></div>
              <div><label htmlFor="o-r" className="label">Resistance (Ω)</label><input id="o-r" className="field" value={resistance} onChange={(e) => setResistance(e.target.value)} /></div>
            </div>
          )}

          {problemType === 'physics_force' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div><label htmlFor="f-m" className="label">Mass (kg)</label><input id="f-m" className="field" value={massKg} onChange={(e) => setMassKg(e.target.value)} /></div>
              <div><label htmlFor="f-a" className="label">Acceleration (m/s²)</label><input id="f-a" className="field" value={accelForce} onChange={(e) => setAccelForce(e.target.value)} /></div>
            </div>
          )}

          {problemType === 'chemistry_balance' && (
            <div>
              <label htmlFor="ch-eq" className="label">Chemical equation (use -&gt;)</label>
              <input id="ch-eq" className="field" value={equation} onChange={(e) => setEquation(e.target.value)} />
            </div>
          )}

          {problemType === 'chemistry_half_life' && (
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="hl-order" className="label">Order</label>
                <select id="hl-order" className="field" value={order} onChange={(e) => setOrder(e.target.value)}>
                  <option value="1">First order (1)</option>
                  <option value="0">Zero order (0)</option>
                </select>
              </div>
              <div><label htmlFor="hl-k" className="label">Rate constant k</label><input id="hl-k" className="field" value={rateConst} onChange={(e) => setRateConst(e.target.value)} /></div>
              <div><label htmlFor="hl-c" className="label">Initial conc [R]₀ (order 0)</label><input id="hl-c" className="field" value={initConc} onChange={(e) => setInitConc(e.target.value)} /></div>
            </div>
          )}

          {problemType === 'biology_punnett' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div><label htmlFor="b-p1" className="label">Parent 1 genotype</label><input id="b-p1" className="field" value={parent1} onChange={(e) => setParent1(e.target.value)} /></div>
              <div><label htmlFor="b-p2" className="label">Parent 2 genotype</label><input id="b-p2" className="field" value={parent2} onChange={(e) => setParent2(e.target.value)} /></div>
            </div>
          )}

          {problemType === 'graph_analyze' && (
            <div className="space-y-3">
              <div>
                <label htmlFor="g-pts" className="label">Points (x,y pairs separated by semicolons)</label>
                <input id="g-pts" className="field" value={pointsText} onChange={(e) => setPointsText(e.target.value)} />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div><label htmlFor="g-xl" className="label">x-axis label</label><input id="g-xl" className="field" value={xLabel} onChange={(e) => setXLabel(e.target.value)} /></div>
                <div><label htmlFor="g-yl" className="label">y-axis label</label><input id="g-yl" className="field" value={yLabel} onChange={(e) => setYLabel(e.target.value)} /></div>
              </div>
            </div>
          )}

          <button type="submit" disabled={busy} className="btn btn-primary">
            {busy ? 'Solving…' : 'Solve deterministically'}
          </button>
        </form>
      </section>

      {solution && (
        <section aria-labelledby="stem-result-heading" className="card p-5 sm:p-6 max-w-3xl">
          <h2 id="stem-result-heading" className="h2">Verified solver result</h2>
          <p role="status" aria-live="polite" className="notice notice-info mb-3">
            <strong>Answer: {solution.answer}</strong>
            {solution.unit ? ` (${solution.unit})` : ''}. Source: deterministic solver contract (not independent teacher approval or mastery).
          </p>
          <p className="mb-4">{solution.spoken_summary}</p>

          {solution.steps.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn btn-outline btn-sm" disabled={stepIdx <= 0}
                  onClick={() => { const prev = Math.max(0, stepIdx - 1); setStepIdx(prev); speakStep(prev) }}>
                  Previous step
                </button>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => speakStep(stepIdx)}>
                  Repeat step
                </button>
                <button type="button" className="btn btn-outline btn-sm" disabled={stepIdx >= solution.steps.length - 1}
                  onClick={() => { const next = Math.min(solution.steps.length - 1, stepIdx + 1); setStepIdx(next); speakStep(next) }}>
                  Next step
                </button>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => announce(solution.spoken_summary)}>
                  Read summary
                </button>
                <button type="button" className="btn btn-dark btn-sm" onClick={askAiTeacher}>
                  Explain with AI Teacher
                </button>
              </div>
              <ol className="space-y-2">
                {solution.steps.map((st, idx) => (
                  <li key={st.index} className={`card-soft p-3 ${idx === stepIdx ? 'border-2 border-[var(--accent)]' : ''}`}
                    aria-current={idx === stepIdx ? 'step' : undefined}>
                    <p className="font-semibold">Step {st.index}: {st.label}</p>
                    <p className="font-mono text-sm mt-1">{st.expression}</p>
                    <p className="hint mt-1">{st.explanation}</p>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </section>
      )}
    </>
  )
}
