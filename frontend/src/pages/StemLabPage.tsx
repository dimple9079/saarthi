import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { PageHeading, useAnnounce } from '../lib/a11y'
import StepwiseScribePanel from '../components/StepwiseScribePanel'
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
  math_integral: { subject: 'Mathematics', label: 'Polynomial integral (indefinite & definite)' },
  matrix_multiply: { subject: 'Mathematics', label: 'Matrix multiplication (A × B)' },
  math_circle: { subject: 'Mathematics', label: 'Coordinate geometry — Circle' },
  math_parabola: { subject: 'Mathematics', label: 'Coordinate geometry — Parabola' },
  math_ellipse: { subject: 'Mathematics', label: 'Coordinate geometry — Ellipse' },
  math_hyperbola: { subject: 'Mathematics', label: 'Coordinate geometry — Hyperbola' },
  math_vectors: { subject: 'Mathematics', label: 'Vectors & 3D (dot, cross, angle)' },
  math_plane_distance: { subject: 'Mathematics', label: '3D geometry — Point to plane distance' },
  math_limit: { subject: 'Mathematics', label: 'Calculus — Left/right & symbolic limits' },
  math_continuity: { subject: 'Mathematics', label: 'Calculus — Continuity & discontinuities' },
  math_3d_plane: { subject: 'Mathematics', label: '3D geometry — Plane equation & plane angle' },
  math_3d_line_plane: { subject: 'Mathematics', label: '3D geometry — Line & plane intersection/angle' },
  physics_kinematics: { subject: 'Physics', label: 'Kinematics (SI units)' },
  physics_ohms_law: { subject: 'Physics', label: "Ohm's Law & power" },
  physics_force: { subject: 'Physics', label: "Newton's Second Law (F = ma)" },
  physics_projectile: { subject: 'Physics', label: 'Projectile motion (range, height, flight)' },
  physics_inclined_plane: { subject: 'Physics', label: 'Inclined plane & friction (free-body forces)' },
  physics_pendulum: { subject: 'Physics', label: 'Simple pendulum / SHM (period & frequency)' },
  physics_work_energy: { subject: 'Physics', label: 'Work, energy & mechanical energy' },
  physics_circular_motion: { subject: 'Physics', label: 'Uniform circular motion (centripetal force)' },
  physics_gravitation: { subject: 'Physics', label: 'Universal gravitation (force, field, potential)' },
  physics_atwood: { subject: 'Physics', label: 'Atwood machine (connected bodies & tension)' },
  physics_torque_angular: { subject: 'Physics', label: 'Rotational — Torque, α, L & rotational KE' },
  physics_moment_of_inertia: { subject: 'Physics', label: 'Rotational — Moment of inertia & rolling' },
  physics_angular_conservation: { subject: 'Physics', label: 'Rotational — Angular momentum conservation' },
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
  const linkedTopicId = Number(searchParams.get('topic_id') || '')
  const hasLinkedTopic = Number.isInteger(linkedTopicId) && linkedTopicId > 0
  const linkedTopicTitle = searchParams.get('topic') || ''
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
  const [circleH, setCircleH] = useState('2')
  const [circleK, setCircleK] = useState('3')
  const [circleR, setCircleR] = useState('5')
  const [paraA, setParaA] = useState('2')
  const [paraOrient, setParaOrient] = useState('y2=4ax')
  const [vec1Text, setVec1Text] = useState('1, 2, 3')
  const [vec2Text, setVec2Text] = useState('4, 5, 6')
  const [projSpeed, setProjSpeed] = useState('20')
  const [projAngle, setProjAngle] = useState('30')
  const [inclineAngle, setInclineAngle] = useState('30')
  const [inclineMu, setInclineMu] = useState('0.2')
  const [pendLength, setPendLength] = useState('1')
  const [conicOrient, setConicOrient] = useState('horizontal')
  const [conicA, setConicA] = useState('5')
  const [conicB, setConicB] = useState('3')
  const [intLower, setIntLower] = useState('0')
  const [intUpper, setIntUpper] = useState('2')
  const [planePointText, setPlanePointText] = useState('1, 2, 3')
  const [planeNormalText, setPlaneNormalText] = useState('2, -1, 2')
  const [planeD, setPlaneD] = useState('3')
  const [workForce, setWorkForce] = useState('20')
  const [workDist, setWorkDist] = useState('5')
  const [workAngle, setWorkAngle] = useState('0')
  const [workSpeed, setWorkSpeed] = useState('4')
  const [workHeight, setWorkHeight] = useState('2')
  const [circRadius, setCircRadius] = useState('2')
  const [circSpeed, setCircSpeed] = useState('6')
  const [gravM1, setGravM1] = useState('5.97e24')
  const [gravM2, setGravM2] = useState('70')
  const [gravDist, setGravDist] = useState('6.37e6')
  const [atwoodM1, setAtwoodM1] = useState('5')
  const [atwoodM2, setAtwoodM2] = useState('3')
  const [limitExpr, setLimitExpr] = useState('sin(x)/x')
  const [limitX0, setLimitX0] = useState('0')
  const [limitSide, setLimitSide] = useState('both')
  const [secondNormalText, setSecondNormalText] = useState('')
  const [linePointText, setLinePointText] = useState('1, 0, 0')
  const [lineDirText, setLineDirText] = useState('1, 1, 1')
  const [torqueR, setTorqueR] = useState('0.5')
  const [torqueF, setTorqueF] = useState('20')
  const [torqueAng, setTorqueAng] = useState('90')
  const [torqueI, setTorqueI] = useState('2')
  const [torqueOmega, setTorqueOmega] = useState('3')
  const [moiShape, setMoiShape] = useState('solid_sphere')
  const [moiRadius, setMoiRadius] = useState('0.5')
  const [moiLength, setMoiLength] = useState('1')
  const [consI1, setConsI1] = useState('4')
  const [consW1, setConsW1] = useState('5')
  const [consI2, setConsI2] = useState('2')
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
  const [expType, setExpType] = useState<'physics_motion' | 'math_derivative_tangent' | 'chemistry_kinetics' | 'biology_population'>('physics_motion')
  const [expPrediction, setExpPrediction] = useState('')
  const [expParam1, setExpParam1] = useState('0')
  const [expParam2, setExpParam2] = useState('2')
  const [expParam3, setExpParam3] = useState('5')
  const [expBusy, setExpBusy] = useState(false)
  const [expResult, setExpResult] = useState<StemSolution | null>(null)
  const [expErr, setExpErr] = useState<string | null>(null)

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
      case 'math_circle':
        return { problem_type: problemType, h: numOrNull(circleH), k: numOrNull(circleK), r: numOrNull(circleR) }
      case 'math_parabola':
        return { problem_type: problemType, a: numOrNull(paraA), orientation: paraOrient }
      case 'math_ellipse':
      case 'math_hyperbola':
        return { problem_type: problemType, h: numOrNull(circleH), k: numOrNull(circleK), a: numOrNull(conicA), b: numOrNull(conicB), orientation: conicOrient }
      case 'math_integral':
        return {
          problem_type: problemType,
          coefficients: coefficients.split(',').map((x) => Number(x.trim())).filter((n) => Number.isFinite(n)),
          lower: numOrNull(intLower),
          upper: numOrNull(intUpper),
        }
      case 'math_plane_distance':
        return {
          problem_type: problemType,
          point: planePointText.split(',').map((x) => Number(x.trim())).filter((n) => Number.isFinite(n)),
          normal: planeNormalText.split(',').map((x) => Number(x.trim())).filter((n) => Number.isFinite(n)),
          d: numOrNull(planeD),
        }
      case 'math_limit':
        return { problem_type: problemType, expression: limitExpr, x0: numOrNull(limitX0), side: limitSide }
      case 'math_continuity':
        return { problem_type: problemType, expression: limitExpr, x0: numOrNull(limitX0) }
      case 'math_3d_plane': {
        const sn = secondNormalText.trim()
          ? secondNormalText.split(',').map((x) => Number(x.trim())).filter((n) => Number.isFinite(n))
          : null
        return {
          problem_type: problemType,
          point: planePointText.split(',').map((x) => Number(x.trim())).filter((n) => Number.isFinite(n)),
          normal: planeNormalText.split(',').map((x) => Number(x.trim())).filter((n) => Number.isFinite(n)),
          ...(sn ? { second_normal: sn } : {}),
        }
      }
      case 'math_3d_line_plane':
        return {
          problem_type: problemType,
          line_point: linePointText.split(',').map((x) => Number(x.trim())).filter((n) => Number.isFinite(n)),
          line_dir: lineDirText.split(',').map((x) => Number(x.trim())).filter((n) => Number.isFinite(n)),
          normal: planeNormalText.split(',').map((x) => Number(x.trim())).filter((n) => Number.isFinite(n)),
          d: numOrNull(planeD),
        }
      case 'physics_torque_angular':
        return {
          problem_type: problemType,
          radius_m: numOrNull(torqueR),
          force_n: numOrNull(torqueF),
          angle_deg: numOrNull(torqueAng),
          inertia_kgm2: numOrNull(torqueI),
          omega_rads: numOrNull(torqueOmega),
        }
      case 'physics_moment_of_inertia':
        return {
          problem_type: problemType,
          shape: moiShape,
          mass_kg: numOrNull(massKg),
          radius_m: numOrNull(moiRadius),
          length_m: numOrNull(moiLength),
        }
      case 'physics_angular_conservation':
        return {
          problem_type: problemType,
          i1_kgm2: numOrNull(consI1),
          omega1_rads: numOrNull(consW1),
          i2_kgm2: numOrNull(consI2),
        }
      case 'math_vectors':
        return {
          problem_type: problemType,
          v1: vec1Text.split(',').map((x) => Number(x.trim())).filter((n) => Number.isFinite(n)),
          v2: vec2Text.split(',').map((x) => Number(x.trim())).filter((n) => Number.isFinite(n)),
        }
      case 'physics_projectile':
        return { problem_type: problemType, u: numOrNull(projSpeed), angle_deg: numOrNull(projAngle), g: 9.8 }
      case 'physics_inclined_plane':
        return { problem_type: problemType, mass_kg: numOrNull(massKg), angle_deg: numOrNull(inclineAngle), mu: numOrNull(inclineMu), g: 9.8 }
      case 'physics_pendulum':
        return { problem_type: problemType, length_m: numOrNull(pendLength), g: 9.8 }
      case 'physics_work_energy':
        return { problem_type: problemType, mass_kg: numOrNull(massKg), force_n: numOrNull(workForce), distance_m: numOrNull(workDist), angle_deg: numOrNull(workAngle), speed_ms: numOrNull(workSpeed), height_m: numOrNull(workHeight), g: 9.8 }
      case 'physics_circular_motion':
        return { problem_type: problemType, mass_kg: numOrNull(massKg), radius_m: numOrNull(circRadius), speed_ms: numOrNull(circSpeed) }
      case 'physics_gravitation':
        return { problem_type: problemType, mass1_kg: numOrNull(gravM1), mass2_kg: numOrNull(gravM2), distance_m: numOrNull(gravDist) }
      case 'physics_atwood':
        return { problem_type: problemType, m1_kg: numOrNull(atwoodM1), m2_kg: numOrNull(atwoodM2), g: 9.8 }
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
      if (hasLinkedTopic) payload.topic_id = linkedTopicId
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

  const buildAskTeacherPath = () => {
    const base = hasLinkedTopic ? `/topics/${linkedTopicId}/ask` : '/ask'
    if (!solution) return base
    const q = `Please explain this verified ${solution.subject} solution step by step without changing the computed answer (${solution.answer}): ${solution.spoken_summary}`
    return `${base}?${new URLSearchParams({ voice_q: q, request: String(Date.now()) }).toString()}`
  }

  const askAiTeacher = () => {
    if (!solution) return
    navigate(buildAskTeacherPath())
  }

  async function runExperiment(e: React.FormEvent) {
    e.preventDefault()
    setExpBusy(true)
    setExpErr(null)
    try {
      const p1 = Number(expParam1)
      const p2 = Number(expParam2)
      const p3 = Number(expParam3)
      const params: Record<string, unknown> =
        expType === 'physics_motion'
          ? { u: p1, a: p2, t_max: p3, steps: 5 }
          : expType === 'math_derivative_tangent'
            ? { coefficients: [0, p1, p2], x_at: p3, steps: 4 }
            : expType === 'chemistry_kinetics'
              ? { order: 1, rate_constant: p1, initial_conc: p2, t_max: p3, steps: 5 }
              : { model: 'logistic', n0: p1, r: p2, carrying_capacity: p3, t_max: 5, steps: 5 }
      const res = await api.post<StemSolution>('/api/stem/simulate', {
        experiment_type: expType,
        params,
        prediction: expPrediction.trim() || undefined,
      })
      setExpResult(res)
      announce(`Experiment completed. ${res.spoken_summary}`)
    } catch (error) {
      const msg = error instanceof ApiError ? error.message : 'Could not run experiment.'
      setExpErr(msg)
      announce(msg, 'assertive')
    } finally {
      setExpBusy(false)
    }
  }

  return (
    <>
      <PageHeading title="STEM Lab" eyebrow="Deterministic solvers · step-by-step · zero eval">
        STEM Lab
      </PageHeading>
      <p className="hint max-w-3xl mb-6">
        Computations run through SAARTHI&apos;s validated deterministic solvers (Mathematics, Physics, Chemistry, Biology, and Graph Intelligence). Viewing a solution never counts as demonstrated mastery.
      </p>

      {hasLinkedTopic && (
        <nav aria-label="Lesson context" className="mb-6">
          <ul className="flex flex-wrap gap-2">
            <li><Link className="btn btn-outline btn-sm" to={`/topics/${linkedTopicId}`}>Back to lesson{linkedTopicTitle ? `: ${linkedTopicTitle}` : ''}</Link></li>
            <li><Link className="btn btn-outline btn-sm" to={buildAskTeacherPath()}>Ask AI Teacher about this topic</Link></li>
            <li><Link className="btn btn-primary btn-sm" to={`/topics/${linkedTopicId}/practice`}>Practice this topic</Link></li>
          </ul>
        </nav>
      )}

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

          {problemType === 'math_circle' && (
            <div className="grid gap-3 sm:grid-cols-3">
              <div><label htmlFor="c-h" className="label">Centre h</label><input id="c-h" className="field" value={circleH} onChange={(e) => setCircleH(e.target.value)} /></div>
              <div><label htmlFor="c-k" className="label">Centre k</label><input id="c-k" className="field" value={circleK} onChange={(e) => setCircleK(e.target.value)} /></div>
              <div><label htmlFor="c-r" className="label">Radius r</label><input id="c-r" className="field" value={circleR} onChange={(e) => setCircleR(e.target.value)} /></div>
            </div>
          )}

          {problemType === 'math_parabola' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div><label htmlFor="p-a" className="label">Parameter a (non-zero)</label><input id="p-a" className="field" value={paraA} onChange={(e) => setParaA(e.target.value)} /></div>
              <div>
                <label htmlFor="p-orient" className="label">Orientation</label>
                <select id="p-orient" className="field" value={paraOrient} onChange={(e) => setParaOrient(e.target.value)}>
                  <option value="y2=4ax">y² = 4ax (horizontal)</option>
                  <option value="x2=4ay">x² = 4ay (vertical)</option>
                </select>
              </div>
            </div>
          )}

          {problemType === 'math_vectors' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div><label htmlFor="v-1" className="label">Vector A (comma-separated, 2D or 3D)</label><input id="v-1" className="field" value={vec1Text} onChange={(e) => setVec1Text(e.target.value)} /></div>
              <div><label htmlFor="v-2" className="label">Vector B (comma-separated, 2D or 3D)</label><input id="v-2" className="field" value={vec2Text} onChange={(e) => setVec2Text(e.target.value)} /></div>
            </div>
          )}

          {problemType === 'physics_projectile' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div><label htmlFor="pr-u" className="label">Launch speed u (m/s)</label><input id="pr-u" className="field" value={projSpeed} onChange={(e) => setProjSpeed(e.target.value)} /></div>
              <div><label htmlFor="pr-ang" className="label">Launch angle (degrees)</label><input id="pr-ang" className="field" value={projAngle} onChange={(e) => setProjAngle(e.target.value)} /></div>
            </div>
          )}

          {problemType === 'physics_inclined_plane' && (
            <div className="grid gap-3 sm:grid-cols-3">
              <div><label htmlFor="inc-m" className="label">Mass (kg)</label><input id="inc-m" className="field" value={massKg} onChange={(e) => setMassKg(e.target.value)} /></div>
              <div><label htmlFor="inc-ang" className="label">Incline angle (degrees)</label><input id="inc-ang" className="field" value={inclineAngle} onChange={(e) => setInclineAngle(e.target.value)} /></div>
              <div><label htmlFor="inc-mu" className="label">Friction coefficient μ</label><input id="inc-mu" className="field" value={inclineMu} onChange={(e) => setInclineMu(e.target.value)} /></div>
            </div>
          )}

          {problemType === 'physics_pendulum' && (
            <div>
              <label htmlFor="pend-l" className="label">Pendulum length L (m)</label>
              <input id="pend-l" className="field" value={pendLength} onChange={(e) => setPendLength(e.target.value)} />
            </div>
          )}

          {(problemType === 'math_ellipse' || problemType === 'math_hyperbola') && (
            <div className="grid gap-3 sm:grid-cols-3">
              <div><label htmlFor="con-h" className="label">Centre h</label><input id="con-h" className="field" value={circleH} onChange={(e) => setCircleH(e.target.value)} /></div>
              <div><label htmlFor="con-k" className="label">Centre k</label><input id="con-k" className="field" value={circleK} onChange={(e) => setCircleK(e.target.value)} /></div>
              <div>
                <label htmlFor="con-orient" className="label">Orientation</label>
                <select id="con-orient" className="field" value={conicOrient} onChange={(e) => setConicOrient(e.target.value)}>
                  <option value="horizontal">Horizontal</option>
                  <option value="vertical">Vertical</option>
                </select>
              </div>
              <div><label htmlFor="con-a" className="label">Semi-axis a</label><input id="con-a" className="field" value={conicA} onChange={(e) => setConicA(e.target.value)} /></div>
              <div><label htmlFor="con-b" className="label">Semi-axis b</label><input id="con-b" className="field" value={conicB} onChange={(e) => setConicB(e.target.value)} /></div>
            </div>
          )}

          {problemType === 'math_integral' && (
            <div className="grid gap-3 sm:grid-cols-3">
              <div><label htmlFor="i-coeffs" className="label">Coefficients (c0, c1, c2...)</label><input id="i-coeffs" className="field" value={coefficients} onChange={(e) => setCoefficients(e.target.value)} /></div>
              <div><label htmlFor="i-low" className="label">Lower limit (optional)</label><input id="i-low" className="field" value={intLower} onChange={(e) => setIntLower(e.target.value)} /></div>
              <div><label htmlFor="i-high" className="label">Upper limit (optional)</label><input id="i-high" className="field" value={intUpper} onChange={(e) => setIntUpper(e.target.value)} /></div>
            </div>
          )}

          {problemType === 'math_plane_distance' && (
            <div className="grid gap-3 sm:grid-cols-3">
              <div><label htmlFor="pl-pt" className="label">Point (x, y, z)</label><input id="pl-pt" className="field" value={planePointText} onChange={(e) => setPlanePointText(e.target.value)} /></div>
              <div><label htmlFor="pl-norm" className="label">Normal vector (A, B, C)</label><input id="pl-norm" className="field" value={planeNormalText} onChange={(e) => setPlaneNormalText(e.target.value)} /></div>
              <div><label htmlFor="pl-d" className="label">Constant d (Ax+By+Cz+d=0)</label><input id="pl-d" className="field" value={planeD} onChange={(e) => setPlaneD(e.target.value)} /></div>
            </div>
          )}

          {problemType === 'physics_work_energy' && (
            <div className="grid gap-3 sm:grid-cols-3">
              <div><label htmlFor="we-m" className="label">Mass (kg)</label><input id="we-m" className="field" value={massKg} onChange={(e) => setMassKg(e.target.value)} /></div>
              <div><label htmlFor="we-f" className="label">Force (N)</label><input id="we-f" className="field" value={workForce} onChange={(e) => setWorkForce(e.target.value)} /></div>
              <div><label htmlFor="we-d" className="label">Distance (m)</label><input id="we-d" className="field" value={workDist} onChange={(e) => setWorkDist(e.target.value)} /></div>
              <div><label htmlFor="we-ang" className="label">Force angle (deg)</label><input id="we-ang" className="field" value={workAngle} onChange={(e) => setWorkAngle(e.target.value)} /></div>
              <div><label htmlFor="we-v" className="label">Speed v (m/s, optional)</label><input id="we-v" className="field" value={workSpeed} onChange={(e) => setWorkSpeed(e.target.value)} /></div>
              <div><label htmlFor="we-h" className="label">Height h (m, optional)</label><input id="we-h" className="field" value={workHeight} onChange={(e) => setWorkHeight(e.target.value)} /></div>
            </div>
          )}

          {problemType === 'physics_circular_motion' && (
            <div className="grid gap-3 sm:grid-cols-3">
              <div><label htmlFor="cm-m" className="label">Mass (kg)</label><input id="cm-m" className="field" value={massKg} onChange={(e) => setMassKg(e.target.value)} /></div>
              <div><label htmlFor="cm-r" className="label">Radius (m)</label><input id="cm-r" className="field" value={circRadius} onChange={(e) => setCircRadius(e.target.value)} /></div>
              <div><label htmlFor="cm-v" className="label">Speed (m/s)</label><input id="cm-v" className="field" value={circSpeed} onChange={(e) => setCircSpeed(e.target.value)} /></div>
            </div>
          )}

          {problemType === 'physics_gravitation' && (
            <div className="grid gap-3 sm:grid-cols-3">
              <div><label htmlFor="gr-m1" className="label">Mass 1 (kg)</label><input id="gr-m1" className="field" value={gravM1} onChange={(e) => setGravM1(e.target.value)} /></div>
              <div><label htmlFor="gr-m2" className="label">Mass 2 (kg)</label><input id="gr-m2" className="field" value={gravM2} onChange={(e) => setGravM2(e.target.value)} /></div>
              <div><label htmlFor="gr-r" className="label">Distance r (m)</label><input id="gr-r" className="field" value={gravDist} onChange={(e) => setGravDist(e.target.value)} /></div>
            </div>
          )}

          {problemType === 'physics_atwood' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div><label htmlFor="at-m1" className="label">Mass m1 (kg)</label><input id="at-m1" className="field" value={atwoodM1} onChange={(e) => setAtwoodM1(e.target.value)} /></div>
              <div><label htmlFor="at-m2" className="label">Mass m2 (kg)</label><input id="at-m2" className="field" value={atwoodM2} onChange={(e) => setAtwoodM2(e.target.value)} /></div>
            </div>
          )}

          {(problemType === 'math_limit' || problemType === 'math_continuity') && (
            <div className="grid gap-3 sm:grid-cols-3">
              <div className={problemType === 'math_continuity' ? 'sm:col-span-2' : ''}><label htmlFor="lim-expr" className="label">Expression f(x)</label><input id="lim-expr" className="field" value={limitExpr} onChange={(e) => setLimitExpr(e.target.value)} /></div>
              <div><label htmlFor="lim-x0" className="label">Point x₀</label><input id="lim-x0" className="field" value={limitX0} onChange={(e) => setLimitX0(e.target.value)} /></div>
              {problemType === 'math_limit' && (
                <div>
                  <label htmlFor="lim-side" className="label">Direction</label>
                  <select id="lim-side" className="field" value={limitSide} onChange={(e) => setLimitSide(e.target.value)}>
                    <option value="both">Two-sided (LHL &amp; RHL)</option>
                    <option value="left">Left-hand limit (LHL)</option>
                    <option value="right">Right-hand limit (RHL)</option>
                  </select>
                </div>
              )}
            </div>
          )}

          {problemType === 'math_3d_plane' && (
            <div className="grid gap-3 sm:grid-cols-3">
              <div><label htmlFor="pl3-pt" className="label">Point (x, y, z)</label><input id="pl3-pt" className="field" value={planePointText} onChange={(e) => setPlanePointText(e.target.value)} /></div>
              <div><label htmlFor="pl3-norm" className="label">Normal (A, B, C)</label><input id="pl3-norm" className="field" value={planeNormalText} onChange={(e) => setPlaneNormalText(e.target.value)} /></div>
              <div><label htmlFor="pl3-n2" className="label">Second normal (optional)</label><input id="pl3-n2" className="field" placeholder="e.g. 0, 1, 0" value={secondNormalText} onChange={(e) => setSecondNormalText(e.target.value)} /></div>
            </div>
          )}

          {problemType === 'math_3d_line_plane' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div><label htmlFor="lp-pt" className="label">Line point (x, y, z)</label><input id="lp-pt" className="field" value={linePointText} onChange={(e) => setLinePointText(e.target.value)} /></div>
              <div><label htmlFor="lp-dir" className="label">Line direction (dx, dy, dz)</label><input id="lp-dir" className="field" value={lineDirText} onChange={(e) => setLineDirText(e.target.value)} /></div>
              <div><label htmlFor="lp-norm" className="label">Plane normal (A, B, C)</label><input id="lp-norm" className="field" value={planeNormalText} onChange={(e) => setPlaneNormalText(e.target.value)} /></div>
              <div><label htmlFor="lp-d" className="label">Plane constant d</label><input id="lp-d" className="field" value={planeD} onChange={(e) => setPlaneD(e.target.value)} /></div>
            </div>
          )}

          {problemType === 'physics_torque_angular' && (
            <div className="grid gap-3 sm:grid-cols-3">
              <div><label htmlFor="tq-r" className="label">Lever arm r (m)</label><input id="tq-r" className="field" value={torqueR} onChange={(e) => setTorqueR(e.target.value)} /></div>
              <div><label htmlFor="tq-f" className="label">Force F (N)</label><input id="tq-f" className="field" value={torqueF} onChange={(e) => setTorqueF(e.target.value)} /></div>
              <div><label htmlFor="tq-ang" className="label">Angle θ (deg)</label><input id="tq-ang" className="field" value={torqueAng} onChange={(e) => setTorqueAng(e.target.value)} /></div>
              <div><label htmlFor="tq-i" className="label">Inertia I (kg·m², optional)</label><input id="tq-i" className="field" value={torqueI} onChange={(e) => setTorqueI(e.target.value)} /></div>
              <div><label htmlFor="tq-w" className="label">Angular speed ω (rad/s, optional)</label><input id="tq-w" className="field" value={torqueOmega} onChange={(e) => setTorqueOmega(e.target.value)} /></div>
            </div>
          )}

          {problemType === 'physics_moment_of_inertia' && (
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="moi-shape" className="label">Rigid body</label>
                <select id="moi-shape" className="field" value={moiShape} onChange={(e) => setMoiShape(e.target.value)}>
                  <option value="solid_sphere">Solid sphere</option>
                  <option value="hollow_sphere">Hollow sphere</option>
                  <option value="solid_cylinder">Solid cylinder</option>
                  <option value="hollow_cylinder">Hollow cylinder</option>
                  <option value="disc">Disc</option>
                  <option value="ring">Ring</option>
                  <option value="rod_center">Rod (centre axis)</option>
                  <option value="rod_end">Rod (end axis)</option>
                </select>
              </div>
              <div><label htmlFor="moi-m" className="label">Mass (kg)</label><input id="moi-m" className="field" value={massKg} onChange={(e) => setMassKg(e.target.value)} /></div>
              <div>
                <label htmlFor="moi-dim" className="label">{moiShape.startsWith('rod_') ? 'Length L (m)' : 'Radius R (m)'}</label>
                <input id="moi-dim" className="field" value={moiShape.startsWith('rod_') ? moiLength : moiRadius} onChange={(e) => (moiShape.startsWith('rod_') ? setMoiLength(e.target.value) : setMoiRadius(e.target.value))} />
              </div>
            </div>
          )}

          {problemType === 'physics_angular_conservation' && (
            <div className="grid gap-3 sm:grid-cols-3">
              <div><label htmlFor="ac-i1" className="label">Initial I₁ (kg·m²)</label><input id="ac-i1" className="field" value={consI1} onChange={(e) => setConsI1(e.target.value)} /></div>
              <div><label htmlFor="ac-w1" className="label">Initial ω₁ (rad/s)</label><input id="ac-w1" className="field" value={consW1} onChange={(e) => setConsW1(e.target.value)} /></div>
              <div><label htmlFor="ac-i2" className="label">Final I₂ (kg·m²)</label><input id="ac-i2" className="field" value={consI2} onChange={(e) => setConsI2(e.target.value)} /></div>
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
          {solution.data?.method === 'exact_symbolic_polynomial' && (
            <div className="card-soft p-4 mb-4 space-y-2" role="region" aria-label="Exact symbolic calculus analysis">
              <p className="font-semibold text-sm">Exact symbolic polynomial analysis (domain: {String(solution.data.domain || 'ℝ')})</p>
              <p className="text-sm font-mono">
                f&apos;(x) = {String(solution.data.derivative ?? '')} · f&apos;&apos;(x) = {String(solution.data.second_derivative ?? '')}
              </p>
              {typeof solution.data.tangent_line === 'string' && (
                <p className="text-sm font-mono">Tangent line at x = {String(solution.data.slope_at)}: {solution.data.tangent_line}</p>
              )}
              {solution.data.critical_points_status === 'degree_exceeds_closed_form' ? (
                <p className="hint text-xs">Exact closed-form critical points are not computed for polynomials with derivative degree above 2.</p>
              ) : Array.isArray(solution.data.critical_points) && (solution.data.critical_points as Record<string, unknown>[]).length > 0 ? (
                <div className="table-wrap" tabIndex={0} role="region" aria-label="Exact critical points">
                  <table className="w-full border-collapse text-sm">
                    <caption className="text-left font-semibold p-2">Exact critical points (f&apos;(x) = 0)</caption>
                    <thead>
                      <tr>
                        <th scope="col" className="text-left p-2 bg-[var(--bg-2)]">x</th>
                        <th scope="col" className="text-left p-2 bg-[var(--bg-2)]">f(x)</th>
                        <th scope="col" className="text-left p-2 bg-[var(--bg-2)]">f&apos;&apos;(x)</th>
                        <th scope="col" className="text-left p-2 bg-[var(--bg-2)]">classification</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(solution.data.critical_points as Record<string, unknown>[]).map((cp, i) => (
                        <tr key={i}>
                          <td className="p-2 border-t border-[var(--line-soft)] font-mono">{String(cp.x)}</td>
                          <td className="p-2 border-t border-[var(--line-soft)] font-mono">{String(cp.y)}</td>
                          <td className="p-2 border-t border-[var(--line-soft)] font-mono">{String(cp.f_double_prime)}</td>
                          <td className="p-2 border-t border-[var(--line-soft)]">{String(cp.classification).replace(/_/g, ' ')}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}
              {Array.isArray(solution.data.monotonic_intervals) && (solution.data.monotonic_intervals as { interval: string; behaviour: string }[]).length > 0 && (
                <ul className="text-sm list-disc pl-5">
                  {(solution.data.monotonic_intervals as { interval: string; behaviour: string }[]).map((m, i) => (
                    <li key={i}><span className="font-mono">{m.interval}</span>: {m.behaviour}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
          {(() => {
            const rawTable = Array.isArray(solution.data?.forces)
              ? { label: 'Free-body forces', rows: solution.data.forces as Record<string, unknown>[] }
              : Array.isArray(solution.data?.points)
                ? { label: 'Coordinate points', rows: solution.data.points as Record<string, unknown>[] }
                : Array.isArray(solution.data?.series)
                  ? { label: 'Trajectory / sample series', rows: solution.data.series as Record<string, unknown>[] }
                  : null
            if (!rawTable || rawTable.rows.length === 0) return null
            const cols = Object.keys(rawTable.rows[0])
            return (
              <div className="table-wrap mb-4" tabIndex={0} role="region" aria-label={rawTable.label}>
                <table className="w-full border-collapse text-sm">
                  <caption className="text-left font-semibold p-2">{rawTable.label} ({rawTable.rows.length})</caption>
                  <thead>
                    <tr>{cols.map((col) => <th key={col} scope="col" className="text-left p-2 bg-[var(--bg-2)]">{col}</th>)}</tr>
                  </thead>
                  <tbody>
                    {rawTable.rows.map((row, idx) => (
                      <tr key={idx}>{cols.map((col) => <td key={col} className="p-2 border-t border-[var(--line-soft)] font-mono">{String(row[col])}</td>)}</tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          })()}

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

      <section aria-labelledby="exp-heading" className="atlas-panel p-5 sm:p-6 mt-8 max-w-3xl">
        <h2 id="exp-heading" className="h2">Interactive experiment designer</h2>
        <p className="hint mb-4">
          Predict an outcome, change parameters, and run a reproducible numerical simulation connected to the four approved showcase chapters. Viewing an experiment never counts as mastery.
        </p>
        {expErr && <div role="alert" className="notice notice-bad mb-3">{expErr}</div>}
        <form onSubmit={runExperiment} className="space-y-4">
          <div>
            <label htmlFor="exp-type" className="label">Experiment model</label>
            <select
              id="exp-type"
              className="field"
              value={expType}
              onChange={(e) => {
                const next = e.target.value as typeof expType
                setExpType(next)
                setExpResult(null)
                setExpErr(null)
                if (next === 'physics_motion') { setExpParam1('0'); setExpParam2('2'); setExpParam3('5') }
                else if (next === 'math_derivative_tangent') { setExpParam1('1'); setExpParam2('1'); setExpParam3('2') }
                else if (next === 'chemistry_kinetics') { setExpParam1('0.1'); setExpParam2('1'); setExpParam3('10') }
                else { setExpParam1('10'); setExpParam2('0.5'); setExpParam3('100') }
              }}
            >
              <option value="physics_motion">Physics XI — Motion in a Straight Line (u, a, t_max)</option>
              <option value="math_derivative_tangent">Mathematics XII — Derivative &amp; Tangent (c1, c2, x_at)</option>
              <option value="chemistry_kinetics">Chemistry XII — First-Order Kinetics (k, [R]₀, t_max)</option>
              <option value="biology_population">Biology XII — Logistic Population Growth (N₀, r, K)</option>
            </select>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="exp-p1" className="label">
                {expType === 'physics_motion' ? 'u (m/s)' : expType === 'math_derivative_tangent' ? 'c1 (x coeff)' : expType === 'chemistry_kinetics' ? 'k (rate const)' : 'N₀ (initial)'}
              </label>
              <input id="exp-p1" className="field" value={expParam1} onChange={(e) => setExpParam1(e.target.value)} />
            </div>
            <div>
              <label htmlFor="exp-p2" className="label">
                {expType === 'physics_motion' ? 'a (m/s²)' : expType === 'math_derivative_tangent' ? 'c2 (x² coeff)' : expType === 'chemistry_kinetics' ? '[R]₀ (mol/L)' : 'r (growth rate)'}
              </label>
              <input id="exp-p2" className="field" value={expParam2} onChange={(e) => setExpParam2(e.target.value)} />
            </div>
            <div>
              <label htmlFor="exp-p3" className="label">
                {expType === 'physics_motion' ? 't_max (s)' : expType === 'math_derivative_tangent' ? 'x_at' : expType === 'chemistry_kinetics' ? 't_max (s)' : 'K (capacity)'}
              </label>
              <input id="exp-p3" className="field" value={expParam3} onChange={(e) => setExpParam3(e.target.value)} />
            </div>
          </div>
          <div>
            <label htmlFor="exp-pred" className="label">Your prediction (optional)</label>
            <input id="exp-pred" className="field" placeholder="e.g. velocity will reach 10 m/s" value={expPrediction} onChange={(e) => setExpPrediction(e.target.value)} />
          </div>
          <button type="submit" disabled={expBusy} className="btn btn-primary">
            {expBusy ? 'Running simulation…' : 'Run experiment'}
          </button>
        </form>
        {expResult && (
          <div className="card-soft p-4 mt-4 space-y-3">
            <p role="status" aria-live="polite" className="font-semibold">{expResult.answer}</p>
            <p className="text-sm">{expResult.spoken_summary}</p>
            {Array.isArray(expResult.data?.series) && (expResult.data.series as Record<string, unknown>[]).length > 0 && (() => {
              const rows = expResult.data.series as Record<string, number>[]
              const cols = Object.keys(rows[0])
              return (
                <div className="table-wrap" tabIndex={0} role="region" aria-label="Experiment simulation data table">
                  <table className="w-full border-collapse text-sm">
                    <caption className="text-left font-semibold p-2">Generated data series ({rows.length} samples)</caption>
                    <thead>
                      <tr>
                        {cols.map((col) => (
                          <th key={col} scope="col" className="text-left p-2 bg-[var(--bg-2)]">{col}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((row, idx) => (
                        <tr key={idx}>
                          {cols.map((col) => (
                            <td key={col} className="p-2 border-t border-[var(--line-soft)] font-mono">{String(row[col])}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            })()}
            <ol className="space-y-1 text-sm">
              {expResult.steps.map((st) => (
                <li key={st.index}><strong>Step {st.index} ({st.label}):</strong> {st.expression}</li>
              ))}
            </ol>
          </div>
        )}
      </section>
      <StepwiseScribePanel />
    </>
  )
}
